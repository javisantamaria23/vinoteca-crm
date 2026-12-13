-- =====================================================================
-- Paso 8 · Atributos calculados de cada contacto
-- Nada de esto se escribe a mano: todo se calcula a partir de las
-- interacciones y los consentimientos. Si los datos cambian, cambia.
--
-- Cómo usarlo: pegar entero en Supabase → SQL Editor → Run.
-- =====================================================================

-- Fecha de referencia ("hoy" para el proyecto). Fija, para que las cifras
-- sean reproducibles mientras se corrige el trabajo. Para usar la fecha
-- real bastaría con poner current_date.
create table if not exists crm_config (
  id           int primary key default 1 check (id = 1),
  as_of_date   date not null
);
insert into crm_config (id, as_of_date) values (1, date '2026-12-01')
on conflict (id) do update set as_of_date = excluded.as_of_date;
alter table crm_config enable row level security;
drop policy if exists "lectura publica" on crm_config;
create policy "lectura publica" on crm_config for select to anon, authenticated using (true);
grant select on crm_config to anon, authenticated;

create or replace view v_contact_metrics as
with cfg as (select as_of_date from crm_config where id = 1),
live as (select * from contact where merged_into is null),
purchases as (
  -- una compra = un pedido o un ticket, no cada línea
  select i.contact_id, i.source_name, i.purchase_ref, min(i.occurred_at)::date as bought_on,
         sum(i.amount_eur) as amount_eur
  from interaction i
  where i.type in ('compra_online', 'compra_tienda')
  group by i.contact_id, i.source_name, i.purchase_ref
),
p_agg as (
  select p.contact_id,
         count(*)                                                          as purchases_total,
         min(p.bought_on)                                                  as first_purchase_on,
         max(p.bought_on)                                                  as last_purchase_on,
         count(*) filter (where p.bought_on > cfg.as_of_date - interval '12 months') as purchases_12m,
         coalesce(sum(p.amount_eur) filter (where p.bought_on > cfg.as_of_date - interval '12 months'), 0) as spend_12m_eur,
         sum(p.amount_eur)                                                 as spend_total_eur,
         bool_or(p.source_name = 'web_orders')                             as buys_online,
         bool_or(p.source_name = 'pos_tickets')                            as buys_store
  from purchases p cross join cfg
  group by p.contact_id
),
band_rank as (
  select i.contact_id, pr.price_band,
         row_number() over (partition by i.contact_id order by sum(i.amount_eur) desc, pr.price_band) as rn
  from interaction i join product pr on pr.product_sku = i.product_sku
  group by i.contact_id, pr.price_band
),
style_pick as (
  select i.contact_id, pr.wine_style,
         row_number() over (partition by i.contact_id order by sum(i.amount_eur) desc, pr.wine_style) as rn
  from interaction i join product pr on pr.product_sku = i.product_sku
  group by i.contact_id, pr.wine_style
),
tastings as (
  select contact_id,
         count(*) filter (where type = 'inscripcion_cata') as tasting_signups,
         count(*) filter (where type = 'asistencia_cata')  as tastings_attended
  from interaction group by contact_id
),
last_touch as (select contact_id, max(occurred_at)::date as last_interaction_on from interaction group by contact_id),
consent as (
  -- estado actual = el evento más reciente (hoy solo existen altas, no bajas)
  select distinct on (contact_id) contact_id, granted, captured_at::date as consent_date, source_name as consent_source
  from consent_event where channel = 'email'
  order by contact_id, captured_at desc
),
sources as (select contact_id, count(distinct source_name) as n_sources, count(*) as n_source_rows
            from contact_source_link group by contact_id)
select
  c.contact_id,
  trim(coalesce(c.first_name, '') || ' ' || coalesce(c.last_name, '')) as full_name,
  c.email_norm, c.phone_norm, c.city,
  case
    when coalesce(a.purchases_total, 0) = 0                               then 'prospecto'
    when a.last_purchase_on <= cfg.as_of_date - interval '9 months'       then 'inactivo'
    when a.purchases_total >= 2                                           then 'recurrente'
    else 'nuevo'
  end                                                                     as lifecycle_stage,
  coalesce(a.purchases_total, 0)                                          as purchases_total,
  coalesce(a.purchases_12m, 0)                                            as purchases_12m,
  coalesce(a.spend_12m_eur, 0)                                            as spend_12m_eur,
  coalesce(a.spend_total_eur, 0)                                          as spend_total_eur,
  a.first_purchase_on, a.last_purchase_on,
  (cfg.as_of_date - a.last_purchase_on)                                   as days_since_last_purchase,
  case when a.spend_12m_eur > 0
       then ntile(10) over (partition by (a.spend_12m_eur > 0) order by a.spend_12m_eur) end as value_decile,
  sp.wine_style                                                           as preferred_style,
  br.price_band                                                           as preferred_price_band,
  case when a.buys_online and a.buys_store then 'ambos'
       when a.buys_online then 'online'
       when a.buys_store  then 'tienda'
       else 'ninguno' end                                                 as channels_used,
  coalesce(t.tasting_signups, 0)                                          as tasting_signups,
  coalesce(t.tastings_attended, 0)                                        as tastings_attended,
  lt.last_interaction_on,
  coalesce(k.granted, false)                                              as consent_email,
  k.consent_date, k.consent_source,
  (c.email_norm is not null and coalesce(k.granted, false))               as email_reachable,
  (coalesce(k.granted, false) and k.consent_date <= cfg.as_of_date - interval '24 months') as needs_repermission,
  coalesce(s.n_sources, 0)                                                as n_sources,
  coalesce(s.n_source_rows, 0)                                            as n_source_rows,
  exists (select 1 from contact_source_link l where l.contact_id = c.contact_id and l.flagged) as has_flags,
  c.name_norm,
  (cfg.as_of_date - a.first_purchase_on)                                  as days_since_first_purchase
from live c
cross join cfg
left join p_agg a        on a.contact_id = c.contact_id
left join style_pick sp  on sp.contact_id = c.contact_id and sp.rn = 1
left join band_rank br   on br.contact_id = c.contact_id and br.rn = 1
left join tastings t     on t.contact_id = c.contact_id
left join last_touch lt  on lt.contact_id = c.contact_id
left join consent k      on k.contact_id = c.contact_id
left join sources s      on s.contact_id = c.contact_id;

alter view v_contact_metrics set (security_invoker = true);
grant select on v_contact_metrics to anon, authenticated;
