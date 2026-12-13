-- =====================================================================
-- Paso 10 · Panel de calidad de datos
-- Seis cifras, cada una con su denominador, calculadas en directo.
-- Cómo usarlo: pegar entero en Supabase → SQL Editor → Run.
-- =====================================================================

create or replace view v_data_quality as
with cfg as (select as_of_date from crm_config where id = 1),
m as (select * from v_contact_metrics),
total_contacts as (select count(*)::int n from m),
-- Cuántos "clientes" contaría cada fuente por su cuenta, sin unificar
naive as (
  select
    (select count(distinct coalesce(email_norm, phone_norm)) from v_web_orders_norm
       where coalesce(email_norm, phone_norm) is not null) +
    (select count(distinct coalesce(card_norm, phone_norm)) from v_pos_tickets_norm
       where coalesce(card_norm, phone_norm) is not null) +
    (select count(distinct coalesce(email_norm, phone_norm, name_norm)) from v_tasting_signups_norm
       where coalesce(email_norm, phone_norm, name_norm) is not null) as n
),
rows_total as (
  select (select count(*) from source_web_orders) + (select count(*) from source_pos_tickets)
       + (select count(*) from source_tasting_signups) as n
),
rows_linked as (select count(*) as n from contact_source_link),
dups as (select count(*) as n from v_exact_duplicates)
select * from (values
  (1, 'email_usable', 'Clientes con un email utilizable',
      (select count(*) from m where email_norm is not null)::int, (select n from total_contacts),
      'Es el techo de cualquier campaña de email. Los demás solo tienen teléfono o tarjeta, o ni eso.'),
  (2, 'consent', 'Clientes con consentimiento de email y email válido',
      (select count(*) from m where email_reachable)::int, (select n from total_contacts),
      'El techo legal real: nadie más puede entrar en una audiencia.'),
  (3, 'duplicates_merged', 'Fichas duplicadas eliminadas al unificar',
      ((select n from naive) - (select n from total_contacts))::int, (select n from naive)::int,
      'Cada fuente por su cuenta contaría esta cantidad de "clientes". Al unificar quedan los contactos únicos: la diferencia son personas que se contaban dos o tres veces.'),
  (4, 'unresolved_rows', 'Filas de origen que no se pueden atribuir a nadie',
      ((select n from rows_total) - (select n from rows_linked) - (select n from dups))::int, (select n from rows_total)::int,
      'Líneas de ticket sin tarjeta ni teléfono: ventas que existen pero no tienen cliente. Los duplicados exactos no se cuentan aquí, porque no son información perdida.'),
  (5, 'stale_24m', 'Clientes sin ninguna interacción en 24 meses',
      (select count(*) from m cross join cfg where last_interaction_on is null
          or last_interaction_on < cfg.as_of_date - interval '24 months')::int, (select n from total_contacts),
      'La base dormida: personas que ocupan sitio pero no se relacionan con la tienda desde hace dos años.'),
  (6, 'unreachable', 'Clientes a los que no se puede contactar por ningún canal',
      (select count(*) from m where not email_reachable)::int, (select n from total_contacts),
      'El único canal con permiso es el email. Quien no tiene email con consentimiento se guarda pero no se puede activar.')
) as t(sort_order, metric_key, label, value, denominator, explanation);

alter view v_data_quality set (security_invoker = true);
grant select on v_data_quality to anon, authenticated;

-- Indicadores de apoyo
create or replace view v_data_quality_extra as
select
  (select count(*) from identity_review_queue where status = 'pendiente')::int   as review_pending,
  (select count(*) from contact_source_link where flagged)::int                  as flagged_links,
  (select count(*) from contact_merge_log)::int                                  as contact_merges,
  (select count(*) from v_exact_duplicates)::int                                 as exact_duplicates,
  (select count(*) from v_contact_metrics where needs_repermission)::int         as needs_repermission,
  (select count(*) from v_contact_metrics where channels_used = 'ambos')::int    as omnichannel,
  (select count(*) from v_contact_metrics where full_name = '')::int             as no_name;
alter view v_data_quality_extra set (security_invoker = true);
grant select on v_data_quality_extra to anon, authenticated;

select * from v_data_quality order by sort_order;
