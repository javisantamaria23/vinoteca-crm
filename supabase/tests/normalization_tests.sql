-- Pruebas de las funciones de normalización (incluidos los casos feos).
-- Ejecutar después de normalization.sql. Si alguna falla, se detiene con un
-- error que dice cuál. Si todas pasan, devuelve una fila "OK".

create temp table _t (fn text, input text, got text, expected text);

insert into _t select 'norm_email', i, norm_email(i), e from (values
  ('ana.mendez@example.com',        'ana.mendez@example.com'),
  ('  ANA.Mendez@Example.COM  ',    'ana.mendez@example.com'),
  ('ana+vinos@example.com',         'ana+vinos@example.com'),   -- no quitamos +etiquetas
  ('sin email',                     null),
  ('-',                             null),
  ('pendiente@',                    null),
  ('juan.garcia@example',           null),
  ('@example.com',                  null),
  ('',                              null),
  (null,                            null)
) v(i, e);

insert into _t select 'norm_phone', i, norm_phone(i), e from (values
  ('612345678',               '+34612345678'),
  ('612 345 678',             '+34612345678'),
  ('+34 612 345 678',         '+34612345678'),
  ('0034612345678',           '+34612345678'),
  ('612-345-678',             '+34612345678'),
  ('(+34) 612 34 56 78',      '+34612345678'),
  ('34612345678',             '+34612345678'),
  ('612345',                  null),     -- demasiado corto
  ('512345678',               null),     -- no empieza por 6, 7, 8 o 9
  ('6123456789',              null),     -- demasiado largo
  ('María López',             null),
  ('',                        null),
  (null,                      null)
) v(i, e);

insert into _t select 'norm_name', i, norm_name(i), e from (values
  ('María López',        'maria lopez'),
  ('MARIA LOPEZ',        'maria lopez'),
  ('  María   López ',   'maria lopez'),
  ('Íñigo Núñez',        'inigo nunez'),
  ('612 345 678',        null),           -- teléfono en el campo del nombre
  ('',                   null),
  (null,                 null)
) v(i, e);

insert into _t select 'display_name', i, display_name(i), e from (values
  ('MARIA LOPEZ',        'Maria Lopez'),
  ('  María   López ',   'María López'),
  ('612 345 678',        null)
) v(i, e);

insert into _t select 'parse_date_any', i, parse_date_any(i)::text, e from (values
  ('2025-03-07',   '2025-03-07'),
  ('07/03/2025',   '2025-03-07'),
  ('31/02/2025',   null),          -- fecha imposible
  ('2025/03/07',   null),          -- formato no previsto: no adivinamos
  ('7/3/2025',     null),
  ('',             null)
) v(i, e);

insert into _t select 'parse_amount', i, parse_amount(i)::text, e from (values
  ('12.90',  '12.90'),
  ('12,90',  '12.90'),
  ('57',     '57'),
  ('12,9',   '12.9'),
  ('1.234,50', null),              -- separador de miles: no adivinamos
  ('abc',    null),
  ('',       null)
) v(i, e);

insert into _t select 'parse_yes_no', i, parse_yes_no(i)::text, e from (values
  ('Sí', 'true'), ('si', 'true'), ('X', 'true'), ('TRUE', 'true'), ('1', 'true'),
  ('No', 'false'), ('0', 'false'),
  ('', null), (null, null), ('quizás', null)
) v(i, e);

insert into _t select 'norm_card', i, norm_card(i), e from (values
  ('SAR12345', 'SAR12345'), (' sar 12345 ', 'SAR12345'), ('12345', null), ('', null)
) v(i, e);

do $$
declare r record; n int := 0;
begin
  for r in select * from _t where got is distinct from expected loop
    raise warning 'FALLA %(%): obtenido %, esperado %', r.fn, coalesce(r.input,'null'), coalesce(r.got,'null'), coalesce(r.expected,'null');
    n := n + 1;
  end loop;
  if n > 0 then raise exception '% pruebas fallidas', n; end if;
end $$;

select 'OK' as resultado, count(*) as pruebas_superadas from _t;
