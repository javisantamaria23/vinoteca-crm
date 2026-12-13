-- =====================================================================
-- Paso 9 · Segmentos
-- Un segmento es una REGLA guardada en JSON, no una lista de personas.
-- Cada vez que se abre, se vuelve a calcular con los datos de ese momento.
--
-- Regla de oro: el consentimiento NO es un criterio que se pueda quitar.
-- Toda audiencia sale de v_audience_base, que ya excluye a quien no ha
-- dado permiso o no tiene un email válido. La interfaz no puede saltárselo.
--
-- Cómo usarlo: ejecutar antes metrics.sql (actualizado) y después este
-- archivo, en Supabase → SQL Editor → Run.
-- =====================================================================

-- La única puerta de entrada a cualquier audiencia
create or replace view v_audience_base as
select * from v_contact_metrics
where consent_email = true and email_norm is not null;
alter view v_audience_base set (security_invoker = true);
grant select on v_audience_base to anon, authenticated;

-- ¿Cumple un contacto la regla? Criterios opcionales que se combinan con Y.
create or replace function segment_rule_matches(m v_contact_metrics, def jsonb)
returns boolean language sql stable as $$
  select
        (def->'stages' is null or jsonb_array_length(def->'stages') = 0 or def->'stages' ? m.lifecycle_stage)
    and (def->'channels' is null or jsonb_array_length(def->'channels') = 0 or def->'channels' ? m.channels_used)
    and (def->'styles' is null or jsonb_array_length(def->'styles') = 0 or def->'styles' ? coalesce(m.preferred_style, ''))
    and (def->>'min_days_since_last_purchase' is null or m.days_since_last_purchase >= (def->>'min_days_since_last_purchase')::int)
    and (def->>'max_days_since_last_purchase' is null or m.days_since_last_purchase <= (def->>'max_days_since_last_purchase')::int)
    and (def->>'min_days_since_first_purchase' is null or m.days_since_first_purchase >= (def->>'min_days_since_first_purchase')::int)
    and (def->>'max_days_since_first_purchase' is null or m.days_since_first_purchase <= (def->>'max_days_since_first_purchase')::int)
    and (def->>'min_purchases_total' is null or m.purchases_total >= (def->>'min_purchases_total')::int)
    and (def->>'max_purchases_total' is null or m.purchases_total <= (def->>'max_purchases_total')::int)
    and (def->>'min_spend_12m' is null or m.spend_12m_eur >= (def->>'min_spend_12m')::numeric)
    and (def->>'min_value_decile' is null or coalesce(m.value_decile, 0) >= (def->>'min_value_decile')::int)
    and (def->>'min_tastings_attended' is null or m.tastings_attended >= (def->>'min_tastings_attended')::int)
$$;

-- Grupo de control: un % fijo de la audiencia, elegido de forma estable a partir
-- del contact_id y del nombre del experimento. La misma persona cae siempre en el
-- mismo grupo, así que el resultado se puede medir después.
create or replace function control_group(contact_id bigint, experiment text, pct int)
returns text language sql immutable as $$
  select case when coalesce(pct, 0) > 0
               and mod(abs(hashtext(coalesce(experiment, '') || ':' || contact_id)), 100) < pct
              then 'control' else 'envío' end
$$;

-- Miembros de un segmento: SIEMPRE desde v_audience_base (con consentimiento)
create or replace function segment_members(def jsonb)
returns table (contact_id bigint, first_name text, full_name text, email_norm text, city text,
               lifecycle_stage text, preferred_style text, preferred_price_band text,
               purchases_total bigint, spend_12m_eur numeric, last_purchase_on date, grupo text)
language sql stable security invoker as $$
  select a.contact_id, split_part(a.full_name, ' ', 1), a.full_name, a.email_norm, a.city,
         a.lifecycle_stage, a.preferred_style, a.preferred_price_band,
         a.purchases_total, a.spend_12m_eur, a.last_purchase_on,
         control_group(a.contact_id, def->>'experiment', (def->>'control_pct')::int)
  from v_audience_base a
  where segment_rule_matches(row(a.*)::v_contact_metrics, def)
  order by a.contact_id
$$;

-- Recuento: cuántos entran y cuántos cumplirían la regla pero se quedan fuera por consentimiento
create or replace function segment_counts(def jsonb)
returns table (audience int, excluded_no_consent int, control int, treatment int)
language sql stable security invoker as $$
  with all_matching as (
    select m.contact_id, (m.consent_email and m.email_norm is not null) as reachable
    from v_contact_metrics m where segment_rule_matches(m, def)
  ), members as (select * from segment_members(def))
  select (select count(*) from members)::int,
         (select count(*) from all_matching where not reachable)::int,
         (select count(*) from members where grupo = 'control')::int,
         (select count(*) from members where grupo = 'envío')::int
$$;

grant execute on function segment_rule_matches(v_contact_metrics, jsonb), control_group(bigint, text, int),
      segment_members(jsonb), segment_counts(jsonb) to anon, authenticated;

-- Guardar un segmento desde la web. La web solo puede LEER tablas; esta función
-- es la única escritura permitida, y valida lo que recibe.
create or replace function save_segment(p_name text, p_description text, p_definition jsonb)
returns bigint language plpgsql security definer set search_path = public as $$
declare new_id bigint;
  allowed text[] := array['stages','channels','styles','min_days_since_last_purchase','max_days_since_last_purchase',
                          'min_days_since_first_purchase','max_days_since_first_purchase','min_purchases_total',
                          'max_purchases_total','min_spend_12m','min_value_decile','min_tastings_attended',
                          'control_pct','experiment','kind','trigger','exclusions','success_metric'];
  k text;
begin
  if p_name is null or length(btrim(p_name)) = 0 or length(p_name) > 80 then
    raise exception 'El nombre es obligatorio (máximo 80 caracteres)';
  end if;
  if length(coalesce(p_description, '')) > 500 then raise exception 'Descripción demasiado larga'; end if;
  if jsonb_typeof(p_definition) <> 'object' then raise exception 'Definición no válida'; end if;
  for k in select jsonb_object_keys(p_definition) loop
    if not k = any(allowed) then raise exception 'Criterio no permitido: %', k; end if;
  end loop;
  if (select count(*) from segment) >= 100 then raise exception 'Se ha alcanzado el máximo de segmentos'; end if;
  perform * from segment_counts(p_definition);  -- comprueba que la regla se puede calcular
  insert into segment (name, description, definition_json) values (btrim(p_name), p_description, p_definition)
  returning segment_id into new_id;
  return new_id;
end $$;
revoke all on function save_segment(text, text, jsonb) from public;
grant execute on function save_segment(text, text, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Plan de activación: 2 segmentos y 1 journey (se recrean si ya existen)
-- ---------------------------------------------------------------------
delete from segment where name in ('Conversión de catas', 'Top 10 % por valor', 'Journey · segunda compra');

insert into segment (name, description, definition_json) values
('Conversión de catas',
 'Prospectos que han asistido al menos a una cata y nunca han comprado. Es la única audiencia donde se justifica un descuento: un 10 % en su primer pedido online.',
 '{"kind":"segmento","stages":["prospecto"],"min_tastings_attended":1}'),
('Top 10 % por valor',
 'Decil 10 de gasto en los últimos 12 meses. Sin descuento: acceso anticipado a vinos de producción limitada. No cuesta margen y protege la relación.',
 '{"kind":"segmento","min_value_decile":10}'),
('Journey · segunda compra',
 'Se activa a los 30 días de la primera compra si no ha habido una segunda. Entran los clientes en etapa "nuevo" cuya primera compra fue hace entre 30 y 60 días. Un 10 % fijo queda como grupo de control y no recibe nada.',
 '{"kind":"journey","stages":["nuevo"],"max_purchases_total":1,"min_days_since_first_purchase":30,"max_days_since_first_purchase":60,"control_pct":10,"experiment":"segunda-compra-2026","trigger":"Han pasado 30 días desde la primera compra (online o en tienda) y no hay una segunda.","exclusions":"Sin consentimiento o sin email válido (siempre); quien ya ha hecho una segunda compra (sale del journey en cuanto compra); quien ya recibió este journey.","success_metric":"Tasa de segunda compra a 60 días en el grupo de envío frente al grupo de control. La diferencia es el efecto real del journey."}');
