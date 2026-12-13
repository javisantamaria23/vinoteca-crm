-- =====================================================================
-- Paso 7 · Resolución de identidad
--
-- Convierte las filas de las tres fuentes en personas (contact), en
-- cinco pasadas de la señal más fuerte a la más débil, y deja escrito
-- en contact_source_link qué regla decidió cada fila.
--
-- Cómo usarlo: pegar entero en Supabase → SQL Editor → Run.
-- Después, para (re)calcular:   select * from resolve_identities();
--
-- Idempotente: cada ejecución reconstruye desde cero el registro de oro
-- (contactos, enlaces, interacciones, consentimientos y cola de revisión)
-- a partir de las fuentes, que nunca se modifican. Ejecutarlo dos veces
-- da exactamente el mismo resultado, con los mismos contact_id.
-- =====================================================================

-- Registro de fusiones entre contactos que ya existían (para poder deshacerlas).
create table if not exists contact_merge_log (
  merge_id        bigserial primary key,
  loser_id        bigint not null references contact(contact_id),
  survivor_id     bigint not null references contact(contact_id),
  reason          text not null,
  source_name     text not null,
  source_row_id   bigint not null,
  merged_at       timestamptz not null default now()
);
alter table contact_merge_log enable row level security;
drop policy if exists "lectura publica" on contact_merge_log;
create policy "lectura publica" on contact_merge_log for select to anon, authenticated using (true);
grant select on contact_merge_log to anon, authenticated;

-- Resultado de la última ejecución, por pasada.
create table if not exists resolution_run_stats (
  step          text primary key,
  sort_order    int not null,
  documents     int not null,     -- pedidos, tickets o inscripciones
  source_rows   int not null,     -- filas (líneas) de origen
  description   text not null,
  run_at        timestamptz not null default now()
);
alter table resolution_run_stats enable row level security;
drop policy if exists "lectura publica" on resolution_run_stats;
create policy "lectura publica" on resolution_run_stats for select to anon, authenticated using (true);
grant select on resolution_run_stats to anon, authenticated;

-- ---------------------------------------------------------------------
-- Duplicados exactos: filas idénticas en todo salvo raw_id. Se queda la
-- primera; las demás no se resuelven ni generan interacciones (si no,
-- contaríamos dos veces la misma venta).
-- ---------------------------------------------------------------------
create or replace view v_exact_duplicates as
select 'web_orders'::text as source_name, raw_id from (
  select raw_id, row_number() over (partition by order_id, line_no, customer_email, customer_name, phone,
         ordered_at, product_sku, qty, amount_eur, shipping_city, newsletter_optin order by raw_id) rn
  from source_web_orders) x where rn > 1
union all
select 'pos_tickets', raw_id from (
  select raw_id, row_number() over (partition by ticket_id, line_no, loyalty_card, phone, sold_at,
         product_sku, qty, amount_eur order by raw_id) rn
  from source_pos_tickets) x where rn > 1
union all
select 'tasting_signups', raw_id from (
  select raw_id, row_number() over (partition by signup_id, full_name, email, mobile, city, tasting_name,
         tasting_date, signed_up_on, attended, consent_checkbox order by raw_id) rn
  from source_tasting_signups) x where rn > 1;
alter view v_exact_duplicates set (security_invoker = true);
grant select on v_exact_duplicates to anon, authenticated;

-- ---------------------------------------------------------------------
-- Documentos a resolver: un pedido, un ticket o una inscripción, con sus
-- identificadores ya normalizados. Todas las líneas de un mismo documento
-- son de la misma persona, así que se decide una vez por documento.
-- Orden fijo: primero web (la fuente más rica), luego catas, luego tienda;
-- dentro de cada una, por fecha.
-- ---------------------------------------------------------------------
create or replace view v_resolution_input as
with d as (select * from v_exact_duplicates)
select 1 as src_order, 'web_orders'::text as source_name, w.order_id as doc_id,
       min(w.occurred_on) as doc_date,
       max(w.email_norm) as email_norm, max(w.phone_norm) as phone_norm, null::text as card_norm,
       max(w.name_norm) as name_norm, max(w.name_display) as name_display,
       max(w.city_norm) as city_norm, max(w.city_display) as city_display,
       array_agg(w.raw_id order by w.raw_id) as raw_ids
from v_web_orders_norm w
where not exists (select 1 from d where d.source_name = 'web_orders' and d.raw_id = w.raw_id)
group by w.order_id
union all
select 2, 'tasting_signups', t.signup_id, min(t.occurred_on),
       max(t.email_norm), max(t.phone_norm), null,
       max(t.name_norm), max(t.name_display), max(t.city_norm), max(t.city_display),
       array_agg(t.raw_id order by t.raw_id)
from v_tasting_signups_norm t
where not exists (select 1 from d where d.source_name = 'tasting_signups' and d.raw_id = t.raw_id)
group by t.signup_id
union all
select 3, 'pos_tickets', p.ticket_id, min(p.occurred_on),
       null, max(p.phone_norm), max(p.card_norm),
       null, null, null, null,
       array_agg(p.raw_id order by p.raw_id)
from v_pos_tickets_norm p
where not exists (select 1 from d where d.source_name = 'pos_tickets' and d.raw_id = p.raw_id)
group by p.ticket_id;

-- ---------------------------------------------------------------------
-- Fusión de dos contactos existentes: sobrevive el más antiguo (menor id).
-- El perdedor NO se borra: queda con merged_into apuntando al superviviente.
-- ---------------------------------------------------------------------
create or replace function merge_contacts(a bigint, b bigint, why text, src text, src_row bigint)
returns bigint language plpgsql as $$
declare survivor bigint := least(a, b); loser bigint := greatest(a, b);
begin
  if a = b then return a; end if;
  update contact_identifier set contact_id = survivor where contact_id = loser;
  update contact_source_link set contact_id = survivor, flagged = true,
         flag_reason = coalesce(flag_reason || '; ', '') || 'fusionado desde #' || loser
   where contact_id = loser;
  update interaction set contact_id = survivor where contact_id = loser;
  update consent_event set contact_id = survivor where contact_id = loser;
  update identity_review_queue set candidate_contact_id = survivor where candidate_contact_id = loser;
  update identity_review_queue set new_contact_id = survivor where new_contact_id = loser;
  update contact s set
     email_norm = coalesce(s.email_norm, l.email_norm), phone_norm = coalesce(s.phone_norm, l.phone_norm),
     first_name = coalesce(s.first_name, l.first_name), last_name = coalesce(s.last_name, l.last_name),
     name_norm  = coalesce(s.name_norm, l.name_norm),   city = coalesce(s.city, l.city)
    from contact l where s.contact_id = survivor and l.contact_id = loser;
  update contact set merged_into = survivor where contact_id = loser or merged_into = loser;
  insert into contact_merge_log (loser_id, survivor_id, reason, source_name, source_row_id)
  values (loser, survivor, why, src, src_row);
  return survivor;
end $$;

-- Añade un identificador a un contacto si aún no lo tiene nadie.
create or replace function add_identifier(c bigint, t text, v text, src text)
returns void language sql as $$
  insert into contact_identifier (contact_id, id_type, id_value_norm, source_name)
  select c, t, v, src where v is not null
  on conflict (id_type, id_value_norm) do nothing;
$$;

-- ---------------------------------------------------------------------
-- La rutina principal
-- ---------------------------------------------------------------------
create or replace function resolve_identities()
returns table (paso text, documentos int, filas int, descripcion text)
language plpgsql as $$
declare
  r record;
  c_email bigint; c_phone bigint; c_card bigint; c bigint;
  method text; score numeric; flag boolean; reason text;
  cand record; first_raw bigint;
begin
  -- 0. Empezar de cero (las fuentes no se tocan)
  truncate contact_merge_log, identity_review_queue, consent_event, interaction,
           contact_source_link, contact_identifier, contact restart identity cascade;
  truncate resolution_run_stats;

  for r in select * from v_resolution_input order by src_order, doc_date, doc_id loop
    first_raw := r.raw_ids[1];
    flag := false; reason := null; c := null;

    -- Tickets sin tarjeta ni teléfono: venta anónima, no es nadie.
    if r.source_name = 'pos_tickets' and r.phone_norm is null and r.card_norm is null then
      insert into resolution_run_stats values ('anonimo', 0, 1, cardinality(r.raw_ids), '', now())
      on conflict (step) do update set documents = resolution_run_stats.documents + 1,
                                       source_rows = resolution_run_stats.source_rows + excluded.source_rows;
      continue;
    end if;

    select contact_id into c_email from contact_identifier where id_type = 'email' and id_value_norm = r.email_norm;
    select contact_id into c_phone from contact_identifier where id_type = 'phone' and id_value_norm = r.phone_norm;
    select contact_id into c_card  from contact_identifier where id_type = 'loyalty_card' and id_value_norm = r.card_norm;

    if c_email is not null then
      -- PASADA 1: el email normalizado ya existe
      method := 'p1_email'; score := 1.00; c := c_email;
      if exists (select 1 from contact k where k.contact_id = c and k.name_norm is not null
                 and r.name_norm is not null and k.name_norm <> r.name_norm) then
        flag := true; reason := 'mismo email con otro nombre (posible email compartido)';
      end if;
      if c_phone is not null and c_phone <> c then
        c := merge_contacts(c, c_phone, 'el email y el teléfono apuntaban a contactos distintos', r.source_name, first_raw);
        flag := true; reason := coalesce(reason || '; ', '') || 'une dos contactos (email + teléfono)';
      end if;

    elsif r.email_norm is null and (c_phone is not null or c_card is not null) then
      -- PASADA 2: sin email, el teléfono o la tarjeta ya existen
      method := 'p2_phone_or_card'; score := 0.95; c := coalesce(c_phone, c_card);
      if c_phone is not null and c_card is not null and c_phone <> c_card then
        c := merge_contacts(c_phone, c_card, 'el teléfono y la tarjeta apuntaban a contactos distintos', r.source_name, first_raw);
        flag := true; reason := 'une dos contactos (teléfono + tarjeta)';
      end if;

    elsif r.email_norm is not null and c_phone is not null then
      -- PASADA 3: email nuevo, pero el teléfono ya es de alguien
      method := 'p3_phone_new_email'; score := 0.80; c := c_phone;
      if exists (select 1 from contact_identifier i where i.contact_id = c and i.id_type = 'email') then
        flag := true; reason := 'mismo teléfono con un email distinto';
      else
        reason := 'teléfono conocido; es el primer email de este contacto';
      end if;

    else
      -- PASADAS 4 y 5: contacto nuevo
      insert into contact (email_norm, phone_norm, first_name, last_name, name_norm, city)
      values (r.email_norm, r.phone_norm,
              split_part(r.name_display, ' ', 1),
              nullif(substr(r.name_display, length(split_part(r.name_display, ' ', 1)) + 2), ''),
              r.name_norm, r.city_display)
      returning contact_id into c;

      method := 'p5_new'; score := 0;
      for cand in
        select k.contact_id from contact k
        where k.merged_into is null and k.contact_id <> c
          and r.name_norm is not null and r.city_norm is not null
          and k.name_norm = r.name_norm and norm_name(k.city) = r.city_norm
      loop
        method := 'p4_new_with_review'; score := 0.50;
        insert into identity_review_queue (source_name, source_row_id, new_contact_id, candidate_contact_id, reason)
        values (r.source_name, first_raw, c, cand.contact_id,
                'mismo nombre y misma ciudad, sin email ni teléfono en común')
        on conflict do nothing;
      end loop;
    end if;

    -- Completar datos que le falten al contacto (nunca se sobrescribe lo que ya tiene)
    update contact k set
       email_norm = coalesce(k.email_norm, r.email_norm),
       phone_norm = coalesce(k.phone_norm, r.phone_norm),
       first_name = coalesce(k.first_name, split_part(r.name_display, ' ', 1)),
       last_name  = coalesce(k.last_name, nullif(substr(r.name_display, length(split_part(r.name_display, ' ', 1)) + 2), '')),
       name_norm  = coalesce(k.name_norm, r.name_norm),
       city       = coalesce(k.city, r.city_display)
     where k.contact_id = c;

    perform add_identifier(c, 'email', r.email_norm, r.source_name);
    perform add_identifier(c, 'phone', r.phone_norm, r.source_name);
    perform add_identifier(c, 'loyalty_card', r.card_norm, r.source_name);

    -- Un enlace por cada fila de origen del documento
    insert into contact_source_link (contact_id, source_name, source_row_id, match_method, match_score, flagged, flag_reason)
    select c, r.source_name, x, method, score, flag, reason from unnest(r.raw_ids) x;

    insert into resolution_run_stats values (method, 0, 1, cardinality(r.raw_ids), '', now())
    on conflict (step) do update set documents = resolution_run_stats.documents + 1,
                                     source_rows = resolution_run_stats.source_rows + excluded.source_rows;
  end loop;

  -- Interacciones (todas apuntan al contact_id, nunca a la fuente)
  insert into interaction (contact_id, occurred_at, type, purchase_ref, product_sku, qty, amount_eur, channel, source_name, source_row_id)
  select l.contact_id, w.occurred_on, 'compra_online', w.order_id, w.product_sku, w.qty, w.amount_eur, 'online', 'web_orders', w.raw_id
  from contact_source_link l join v_web_orders_norm w on l.source_name = 'web_orders' and l.source_row_id = w.raw_id
  union all
  select l.contact_id, p.occurred_on, 'compra_tienda', p.ticket_id, p.product_sku, p.qty, p.amount_eur, 'tienda', 'pos_tickets', p.raw_id
  from contact_source_link l join v_pos_tickets_norm p on l.source_name = 'pos_tickets' and l.source_row_id = p.raw_id
  union all
  select l.contact_id, t.occurred_on, 'inscripcion_cata', t.signup_id, null, null, null, 'cata', 'tasting_signups', t.raw_id
  from contact_source_link l join v_tasting_signups_norm t on l.source_name = 'tasting_signups' and l.source_row_id = t.raw_id
  union all
  select l.contact_id, t.tasting_on, 'asistencia_cata', t.signup_id, null, null, null, 'cata', 'tasting_signups', t.raw_id
  from contact_source_link l join v_tasting_signups_norm t on l.source_name = 'tasting_signups' and l.source_row_id = t.raw_id
  where t.attended;

  -- Consentimiento: solo una casilla MARCADA genera evento. Una sin marcar no es una retirada.
  insert into consent_event (contact_id, channel, granted, source_name, source_row_id, captured_at)
  select distinct on (l.contact_id, w.order_id) l.contact_id, 'email', true, 'web_orders', w.raw_id, w.occurred_on
  from contact_source_link l join v_web_orders_norm w on l.source_name = 'web_orders' and l.source_row_id = w.raw_id
  where w.consent
  union all
  select l.contact_id, 'email', true, 'tasting_signups', t.raw_id, t.occurred_on
  from contact_source_link l join v_tasting_signups_norm t on l.source_name = 'tasting_signups' and l.source_row_id = t.raw_id
  where t.consent;

  -- Filas que no se resuelven a propósito: duplicados exactos
  insert into resolution_run_stats
  select 'duplicado_exacto', 0, 0, count(*)::int, '', now() from v_exact_duplicates;

  update resolution_run_stats s set sort_order = v.o, description = v.d
  from (values
    ('p1_email', 1, 'Pasada 1 · mismo email normalizado: fusión automática'),
    ('p2_phone_or_card', 2, 'Pasada 2 · sin email, mismo teléfono o tarjeta: fusión automática'),
    ('p3_phone_new_email', 3, 'Pasada 3 · email nuevo con un teléfono ya conocido: fusión (marcada si ya tenía otro email)'),
    ('p4_new_with_review', 4, 'Pasada 4 · mismo nombre y ciudad: NO se fusiona, va a la cola de revisión'),
    ('p5_new', 5, 'Pasada 5 · sin coincidencias: contacto nuevo'),
    ('anonimo', 6, 'Ticket sin tarjeta ni teléfono: venta anónima, no se atribuye a nadie'),
    ('duplicado_exacto', 7, 'Fila duplicada exacta: se descarta para no contar dos veces')
  ) v(s, o, d) where s.step = v.s;

  return query select s.step, s.documents, s.source_rows, s.description
               from resolution_run_stats s order by s.sort_order;
end $$;

-- ---------------------------------------------------------------------
-- Evaluación contra la verdad oculta (solo para comprobar, no decide nada)
-- ---------------------------------------------------------------------
create or replace view v_resolution_eval as
with l as (
  select k.contact_id, g.true_person_id
  from contact_source_link k
  join eval_ground_truth g on g.source_name = k.source_name and g.raw_id = k.source_row_id
),
per_contact as (select contact_id, count(distinct true_person_id) n from l group by contact_id),
per_person  as (select true_person_id, count(distinct contact_id) n from l group by true_person_id)
select
  (select count(*) from contact where merged_into is null)::int          as contactos_crm,
  (select count(*) from per_person)::int                                  as personas_reales_identificables,
  (select count(*) from per_contact where n > 1)::int                     as contactos_que_mezclan_personas,
  (select count(*) from per_person where n > 1)::int                      as personas_repartidas_en_varios_contactos,
  (select count(*) from per_person where n = 1)::int                      as personas_resueltas_perfectas;
alter view v_resolution_eval set (security_invoker = true);
grant select on v_resolution_eval to anon, authenticated;

-- Primera ejecución
select * from resolve_identities();
