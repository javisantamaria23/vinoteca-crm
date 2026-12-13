-- =====================================================================
-- Paso 6 · Normalización
-- Funciones puras: reciben el valor tal como llegó y devuelven un valor
-- limpio y comparable, o null si no se puede interpretar. Nunca adivinan
-- y nunca escriben nada en las tablas de origen.
--
-- Cómo usarlo: pegar entero en Supabase → SQL Editor → Run.
-- Se puede ejecutar varias veces.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Email: quitar espacios y pasar a minúsculas. Debe tener la forma
-- algo@dominio.ext; si no, null. NO quitamos "+etiquetas" ni puntos:
-- preferimos un duplicado a fusionar a dos personas distintas.
-- ---------------------------------------------------------------------
create or replace function norm_email(raw text) returns text
language sql immutable as $$
  select case
    when lower(btrim(raw)) ~ '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$'
      then lower(btrim(raw))
  end
$$;

-- ---------------------------------------------------------------------
-- Teléfono (España): quitar espacios, guiones, puntos y paréntesis;
-- quitar el prefijo +34 / 0034 / 34. Lo que queda debe ser un número de
-- 9 cifras que empiece por 6, 7, 8 o 9. Resultado: +34XXXXXXXXX o null.
-- ---------------------------------------------------------------------
create or replace function norm_phone(raw text) returns text
language sql immutable as $$
  with s as (select regexp_replace(coalesce(raw, ''), '[\s\-\.\(\)]', '', 'g') as v),
  t as (
    select case
      when v ~ '^\+34[0-9]{9}$'  then substr(v, 4)
      when v ~ '^0034[0-9]{9}$'  then substr(v, 5)
      when v ~ '^34[0-9]{9}$'    then substr(v, 3)
      else v
    end as v from s
  )
  select case when v ~ '^[6789][0-9]{8}$' then '+34' || v end from t
$$;

-- ---------------------------------------------------------------------
-- Nombre, SOLO para comparar: minúsculas, sin acentos, sin espacios de
-- más. Si contiene cifras (alguien escribió un teléfono en el nombre)
-- o se queda vacío, null. El nombre original se conserva para mostrarlo.
-- ---------------------------------------------------------------------
create or replace function norm_name(raw text) returns text
language sql immutable as $$
  with s as (
    select btrim(regexp_replace(
             translate(lower(coalesce(raw, '')),
                       'áàäâéèëêíìïîóòöôúùüûñç',
                       'aaaaeeeeiiiioooouuuunc'),
             '\s+', ' ', 'g')) as v
  )
  select case when v = '' or v ~ '[0-9]' then null else v end from s
$$;

-- Nombre para mostrar: espacios arreglados y mayúscula inicial en cada palabra.
create or replace function display_name(raw text) returns text
language sql immutable as $$
  select case when norm_name(raw) is null then null
              else initcap(btrim(regexp_replace(raw, '\s+', ' ', 'g'))) end
$$;

-- ---------------------------------------------------------------------
-- Fechas: acepta aaaa-mm-dd o dd/mm/aaaa. Si la fecha no existe
-- (por ejemplo 31/02/2025) o tiene otro formato, null.
-- ---------------------------------------------------------------------
create or replace function parse_date_any(raw text) returns date
language plpgsql immutable as $$
declare v text := btrim(coalesce(raw, ''));
begin
  if v ~ '^\d{4}-\d{2}-\d{2}$' then
    return make_date(substr(v,1,4)::int, substr(v,6,2)::int, substr(v,9,2)::int);
  elsif v ~ '^\d{2}/\d{2}/\d{4}$' then
    return make_date(substr(v,7,4)::int, substr(v,4,2)::int, substr(v,1,2)::int);
  end if;
  return null;
exception when others then
  return null;  -- fecha imposible
end $$;

-- ---------------------------------------------------------------------
-- Importe: admite "12.90" o "12,90". Cualquier otra cosa, null.
-- ---------------------------------------------------------------------
create or replace function parse_amount(raw text) returns numeric
language sql immutable as $$
  select case when btrim(raw) ~ '^\d+([.,]\d{1,2})?$'
              then replace(btrim(raw), ',', '.')::numeric end
$$;

-- ---------------------------------------------------------------------
-- Casillas sí/no (consentimiento, asistencia). Vacío = null (no sabemos),
-- que NO es lo mismo que "no".
-- ---------------------------------------------------------------------
create or replace function parse_yes_no(raw text) returns boolean
language sql immutable as $$
  select case
    when lower(btrim(raw)) in ('1','si','sí','x','true','yes','s') then true
    when lower(btrim(raw)) in ('0','no','false','n') then false
  end
$$;

-- Tarjeta de socio: mayúsculas y sin espacios. Formato SAR + 5 cifras.
create or replace function norm_card(raw text) returns text
language sql immutable as $$
  select case when upper(regexp_replace(coalesce(raw,''), '\s', '', 'g')) ~ '^SAR[0-9]{5}$'
              then upper(regexp_replace(raw, '\s', '', 'g')) end
$$;

-- ---------------------------------------------------------------------
-- Vistas normalizadas: la fuente original al lado de su versión limpia.
-- ---------------------------------------------------------------------
create or replace view v_web_orders_norm as
select raw_id, order_id, line_no::int as line_no,
       norm_email(customer_email)      as email_norm,
       norm_phone(phone)               as phone_norm,
       norm_name(customer_name)        as name_norm,
       display_name(customer_name)     as name_display,
       norm_name(shipping_city)        as city_norm,
       initcap(btrim(shipping_city))   as city_display,
       parse_date_any(ordered_at)      as occurred_on,
       product_sku,
       nullif(btrim(qty), '')::int     as qty,
       parse_amount(amount_eur)        as amount_eur,
       parse_yes_no(newsletter_optin)  as consent
from source_web_orders;

create or replace view v_pos_tickets_norm as
select raw_id, ticket_id, line_no::int as line_no,
       norm_card(loyalty_card)    as card_norm,
       norm_phone(phone)          as phone_norm,
       parse_date_any(sold_at)    as occurred_on,
       product_sku,
       nullif(btrim(qty), '')::int as qty,
       parse_amount(amount_eur)   as amount_eur
from source_pos_tickets;

create or replace view v_tasting_signups_norm as
select raw_id, signup_id,
       norm_email(email)               as email_norm,
       norm_phone(mobile)              as phone_norm,
       norm_name(full_name)            as name_norm,
       display_name(full_name)         as name_display,
       norm_name(city)                 as city_norm,
       initcap(btrim(city))            as city_display,
       tasting_name,
       parse_date_any(tasting_date)    as tasting_on,
       parse_date_any(signed_up_on)    as occurred_on,
       parse_yes_no(attended)          as attended,
       parse_yes_no(consent_checkbox)  as consent
from source_tasting_signups;

-- ---------------------------------------------------------------------
-- Informe: por fuente y campo, cuántos valores llegaron, cuántos venían
-- vacíos y cuántos se descartaron (venían rellenos pero no se pudieron
-- interpretar). Lo que se descarta son hallazgos, no errores del código.
-- ---------------------------------------------------------------------
create or replace view v_normalization_report as
with w as (select * from source_web_orders),
     p as (select * from source_pos_tickets),
     t as (select * from source_tasting_signups)
select * from (
  select 'web_orders' as source_name, 'email' as field, count(*) as total_rows,
         count(*) filter (where nullif(btrim(customer_email),'') is null) as empty_raw,
         count(*) filter (where nullif(btrim(customer_email),'') is not null and norm_email(customer_email) is null) as rejected
  from w
  union all
  select 'web_orders','teléfono', count(*),
         count(*) filter (where nullif(btrim(phone),'') is null),
         count(*) filter (where nullif(btrim(phone),'') is not null and norm_phone(phone) is null) from w
  union all
  select 'web_orders','nombre', count(*),
         count(*) filter (where nullif(btrim(customer_name),'') is null),
         count(*) filter (where nullif(btrim(customer_name),'') is not null and norm_name(customer_name) is null) from w
  union all
  select 'web_orders','fecha', count(*),
         count(*) filter (where nullif(btrim(ordered_at),'') is null),
         count(*) filter (where nullif(btrim(ordered_at),'') is not null and parse_date_any(ordered_at) is null) from w
  union all
  select 'web_orders','importe', count(*),
         count(*) filter (where nullif(btrim(amount_eur),'') is null),
         count(*) filter (where nullif(btrim(amount_eur),'') is not null and parse_amount(amount_eur) is null) from w
  union all
  select 'web_orders','consentimiento', count(*),
         count(*) filter (where nullif(btrim(newsletter_optin),'') is null),
         count(*) filter (where nullif(btrim(newsletter_optin),'') is not null and parse_yes_no(newsletter_optin) is null) from w
  union all
  select 'pos_tickets','tarjeta', count(*),
         count(*) filter (where nullif(btrim(loyalty_card),'') is null),
         count(*) filter (where nullif(btrim(loyalty_card),'') is not null and norm_card(loyalty_card) is null) from p
  union all
  select 'pos_tickets','teléfono', count(*),
         count(*) filter (where nullif(btrim(phone),'') is null),
         count(*) filter (where nullif(btrim(phone),'') is not null and norm_phone(phone) is null) from p
  union all
  select 'pos_tickets','fecha', count(*),
         count(*) filter (where nullif(btrim(sold_at),'') is null),
         count(*) filter (where nullif(btrim(sold_at),'') is not null and parse_date_any(sold_at) is null) from p
  union all
  select 'pos_tickets','importe', count(*),
         count(*) filter (where nullif(btrim(amount_eur),'') is null),
         count(*) filter (where nullif(btrim(amount_eur),'') is not null and parse_amount(amount_eur) is null) from p
  union all
  select 'tasting_signups','email', count(*),
         count(*) filter (where nullif(btrim(email),'') is null),
         count(*) filter (where nullif(btrim(email),'') is not null and norm_email(email) is null) from t
  union all
  select 'tasting_signups','teléfono', count(*),
         count(*) filter (where nullif(btrim(mobile),'') is null),
         count(*) filter (where nullif(btrim(mobile),'') is not null and norm_phone(mobile) is null) from t
  union all
  select 'tasting_signups','nombre', count(*),
         count(*) filter (where nullif(btrim(full_name),'') is null),
         count(*) filter (where nullif(btrim(full_name),'') is not null and norm_name(full_name) is null) from t
  union all
  select 'tasting_signups','fecha de inscripción', count(*),
         count(*) filter (where nullif(btrim(signed_up_on),'') is null),
         count(*) filter (where nullif(btrim(signed_up_on),'') is not null and parse_date_any(signed_up_on) is null) from t
  union all
  select 'tasting_signups','consentimiento', count(*),
         count(*) filter (where nullif(btrim(consent_checkbox),'') is null),
         count(*) filter (where nullif(btrim(consent_checkbox),'') is not null and parse_yes_no(consent_checkbox) is null) from t
) r;

-- Las vistas se leen con los permisos de quien consulta (respetan RLS).
alter view v_web_orders_norm set (security_invoker = true);
alter view v_pos_tickets_norm set (security_invoker = true);
alter view v_tasting_signups_norm set (security_invoker = true);
alter view v_normalization_report set (security_invoker = true);
grant select on v_web_orders_norm, v_pos_tickets_norm, v_tasting_signups_norm, v_normalization_report
  to anon, authenticated;
