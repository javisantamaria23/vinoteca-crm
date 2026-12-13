-- =====================================================================
-- Vinoteca El Sarmiento · CRM
-- Esquema de base de datos (Postgres / Supabase)
-- Todos los datos de este proyecto son inventados.
--
-- Cómo usarlo: pegar el archivo entero en Supabase → SQL Editor → Run.
-- Se puede ejecutar varias veces: borra y vuelve a crear todo.
-- =====================================================================

drop table if exists segment cascade;
drop table if exists identity_review_queue cascade;
drop table if exists consent_event cascade;
drop table if exists interaction cascade;
drop table if exists contact_source_link cascade;
drop table if exists contact_identifier cascade;
drop table if exists contact cascade;
drop table if exists source_tasting_signups cascade;
drop table if exists source_pos_tickets cascade;
drop table if exists source_web_orders cascade;
drop table if exists product cascade;

-- ---------------------------------------------------------------------
-- 1. Capa de negocio: catálogo de vinos
-- ---------------------------------------------------------------------
create table product (
  product_sku  text primary key,
  name         text not null,
  wine_style   text not null check (wine_style in ('tinto','blanco','rosado','espumoso','generoso')),
  region       text not null,
  price_eur    numeric(8,2) not null check (price_eur > 0),
  price_band   text generated always as (
                 case when price_eur < 10 then 'menos de 10'
                      when price_eur < 20 then '10 a 20'
                      when price_eur < 40 then '20 a 40'
                      else 'más de 40' end
               ) stored
);

-- ---------------------------------------------------------------------
-- 2. Fuentes en bruto: tal como llegan, todo en texto, nunca se limpian.
--    raw_id es solo un número de fila; las filas duplicadas se conservan
--    a propósito para poder contarlas.
-- ---------------------------------------------------------------------
create table source_web_orders (
  raw_id            bigserial primary key,
  order_id          text,
  line_no           text,
  customer_email    text,
  customer_name     text,
  phone             text,
  ordered_at        text,      -- llega como aaaa-mm-dd
  product_sku       text,
  qty               text,
  amount_eur        text,
  shipping_city     text,
  newsletter_optin  text,
  loaded_at         timestamptz not null default now()
);

create table source_pos_tickets (
  raw_id        bigserial primary key,
  ticket_id     text,
  line_no       text,
  loyalty_card  text,
  phone         text,
  sold_at       text,          -- llega como dd/mm/aaaa
  product_sku   text,
  qty           text,
  amount_eur    text,
  loaded_at     timestamptz not null default now()
);

create table source_tasting_signups (
  raw_id            bigserial primary key,
  signup_id         text,
  full_name         text,
  email             text,
  mobile            text,
  city              text,
  tasting_name      text,
  tasting_date      text,
  signed_up_on      text,
  attended          text,
  consent_checkbox  text,
  loaded_at         timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 3. La persona (registro de oro). contact_id lo genera el CRM y no
--    cambia nunca. Ningún dato de origen es clave primaria.
-- ---------------------------------------------------------------------
create table contact (
  contact_id   bigserial primary key,
  email_norm   text,                       -- email principal (para mostrar y contactar)
  phone_norm   text,                       -- teléfono principal, formato +34XXXXXXXXX
  first_name   text,
  last_name    text,
  name_norm    text,                       -- minúsculas, sin acentos: solo para comparar
  city         text,
  merged_into  bigint references contact(contact_id),  -- si se fusionó, apunta al superviviente
  created_at   timestamptz not null default now(),
  check (merged_into is null or merged_into <> contact_id)
);
create index on contact (merged_into);

-- Todas las claves con las que reconocemos a una persona.
-- Una misma clave solo puede pertenecer a un contacto.
create table contact_identifier (
  identifier_id  bigserial primary key,
  contact_id     bigint not null references contact(contact_id),
  id_type        text not null check (id_type in ('email','phone','loyalty_card')),
  id_value_norm  text not null,
  source_name    text not null,
  first_seen_at  timestamptz not null default now(),
  unique (id_type, id_value_norm)
);
create index on contact_identifier (contact_id);

-- ---------------------------------------------------------------------
-- 4. Enlace: qué fila de origen se convirtió en qué persona, y por qué.
-- ---------------------------------------------------------------------
create table contact_source_link (
  link_id        bigserial primary key,
  contact_id     bigint not null references contact(contact_id),
  source_name    text not null check (source_name in ('web_orders','pos_tickets','tasting_signups')),
  source_row_id  bigint not null,          -- raw_id de la tabla de origen
  match_method   text not null check (match_method in (
                   'p1_email','p2_phone_or_card','p3_phone_new_email','p4_new_with_review','p5_new')),
  match_score    numeric(3,2) not null,
  flagged        boolean not null default false,
  flag_reason    text,
  linked_at      timestamptz not null default now(),
  unique (source_name, source_row_id)      -- una fila de origen acaba como mucho en un contacto
);
create index on contact_source_link (contact_id);

-- ---------------------------------------------------------------------
-- 5. Lo que pasa: interacciones y consentimiento.
-- ---------------------------------------------------------------------
create table interaction (
  interaction_id  bigserial primary key,
  contact_id      bigint not null references contact(contact_id),
  occurred_at     timestamptz not null,
  type            text not null check (type in (
                    'compra_online','compra_tienda','inscripcion_cata','asistencia_cata')),
  purchase_ref    text,                    -- order_id o ticket_id: una compra = una referencia
  product_sku     text references product(product_sku),
  qty             integer,
  amount_eur      numeric(10,2),
  channel         text not null check (channel in ('online','tienda','cata')),
  source_name     text not null,
  source_row_id   bigint not null
);
create index on interaction (contact_id, occurred_at desc);

create table consent_event (
  consent_event_id  bigserial primary key,
  contact_id        bigint not null references contact(contact_id),
  channel           text not null default 'email' check (channel = 'email'),
  granted           boolean not null,
  source_name       text not null,
  source_row_id     bigint not null,
  captured_at       timestamptz not null
);
create index on consent_event (contact_id, captured_at desc);

-- ---------------------------------------------------------------------
-- 6. Cola de revisión (pasada 4): candidatos que NO se fusionan.
-- ---------------------------------------------------------------------
create table identity_review_queue (
  review_id             bigserial primary key,
  source_name           text not null,
  source_row_id         bigint not null,
  new_contact_id        bigint not null references contact(contact_id),
  candidate_contact_id  bigint not null references contact(contact_id),
  reason                text not null,
  status                text not null default 'pendiente' check (status in ('pendiente','aceptado','rechazado')),
  created_at            timestamptz not null default now(),
  unique (source_name, source_row_id, candidate_contact_id)
);

-- ---------------------------------------------------------------------
-- 7. Segmentos: se guarda la regla, nunca la lista de personas.
-- ---------------------------------------------------------------------
create table segment (
  segment_id       bigserial primary key,
  name             text not null,
  description      text,
  definition_json  jsonb not null,
  created_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 8. Seguridad. Los datos son inventados, pero la web es pública:
--    el visitante anónimo solo puede LEER. Las escrituras se hacen desde
--    el SQL Editor o desde el servidor con la service role key.
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['product','source_web_orders','source_pos_tickets','source_tasting_signups',
                           'contact','contact_identifier','contact_source_link','interaction',
                           'consent_event','identity_review_queue','segment']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "lectura publica" on %I for select to anon, authenticated using (true)', t);
  end loop;
end $$;

-- Permiso explícito de lectura para la API (por si el proyecto no lo da por defecto)
grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to anon, authenticated;

-- ---------------------------------------------------------------------
-- 9. Catálogo inicial (vinos inventados)
-- ---------------------------------------------------------------------
insert into product (product_sku, name, wine_style, region, price_eur) values
  ('T-001','Sarmiento Tinto Joven','tinto','Valencia',7.50),
  ('T-002','Bobal de Altura','tinto','Utiel-Requena',12.90),
  ('T-003','Monastrell Viñas Viejas','tinto','Alicante',16.50),
  ('T-004','Crianza Ribera Alta','tinto','Ribera del Duero',22.00),
  ('T-005','Reserva Cepa Antigua','tinto','Rioja',28.50),
  ('T-006','Gran Reserva Colección','tinto','Rioja',54.00),
  ('B-001','Sarmiento Blanco Joven','blanco','Valencia',6.90),
  ('B-002','Verdejo Lías Finas','blanco','Rueda',10.50),
  ('B-003','Albariño Brisa Atlántica','blanco','Rías Baixas',17.80),
  ('B-004','Merseguera Fermentado en Barrica','blanco','Valencia',24.00),
  ('R-001','Rosado de Bobal','rosado','Utiel-Requena',8.90),
  ('R-002','Rosado Pálido de Garnacha','rosado','Navarra',13.50),
  ('E-001','Cava Brut Nature','espumoso','Requena',11.90),
  ('E-002','Cava Reserva Familiar','espumoso','Penedès',19.50),
  ('E-003','Espumoso Gran Añada','espumoso','Penedès',42.00),
  ('G-001','Fino de Solera','generoso','Jerez',9.80),
  ('G-002','Moscatel Dulce','generoso','Valencia',14.20),
  ('G-003','Oloroso 20 Años','generoso','Jerez',48.00);
