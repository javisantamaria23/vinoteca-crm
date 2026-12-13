# Defectos inyectados y cifras de verdad

Generado por `scripts/generate_data.py` (semilla fija 42). Todos los datos son inventados.
Fecha de referencia del proyecto ("hoy"): 2026-12-01.

## Tamaño de las fuentes

| Fuente | Filas | Unidad |
|---|---|---|
| web_orders.csv | 713 | línea de pedido (495 pedidos) |
| pos_tickets.csv | 600 | línea de ticket (432 tickets) |
| tasting_signups.csv | 176 | inscripción a una cata |
| **Total** | **1489** | |

## La verdad

- Personas reales detrás de los datos: **458**
- Personas reales que aparecen en más de una fuente: **83**
- Personas que nunca han comprado (solo catas): **56**
- Líneas de ticket de clientes de paso, sin ninguna identificación: **92** (en 70 tickets)
- Líneas de ticket de clientes conocidos que ese día no dieron ni tarjeta ni teléfono: **68** (también imposibles de atribuir)

## Defectos inyectados a propósito

| Defecto | Cuántos |
|---|---|
| email con mayúsculas o espacios sobrantes | 67 |
| filas duplicadas exactas (8 web + 5 tienda + 2 catas) | 15 |
| homónimos: personas distintas con el mismo nombre y ciudad | 6 |
| inscripciones a catas con la fecha en dd/mm/aaaa (el resto en aaaa-mm-dd) | 10 |
| inscripciones con el teléfono escrito en el campo del nombre | 8 |
| móviles imposibles (demasiado cortos) en catas | 5 |
| nombre con mayúsculas, sin acentos o con espacios dobles | 133 |
| parejas (2 personas reales) que comparten un mismo email | 4 |
| pedidos con un email inválido (texto basura) pero con teléfono | 6 |
| pedidos online sin email (con teléfono) | 20 |
| personas con dos emails distintos para el mismo teléfono | 12 |
| personas que a veces añaden '+vinos' a su email | 3 |
| personas que en catas no dan email y dan otro móvil (misma persona, sin clave común) | 5 |

## Formatos que cambian según la fuente (no son errores, pero hay que tratarlos)

- Teléfonos escritos de 6 formas distintas: espacios (113), guiones (66), parentesis (47), plano (261), prefijo (100), prefijo_00 (45).
- Fechas: la web usa `aaaa-mm-dd`; la tienda usa `dd/mm/aaaa`.
- Importes: la web usa punto decimal (`12.90`); la tienda usa coma (`12,90`).
- Consentimiento: la web usa `1`/`0`/vacío; las catas usan `Sí`, `si`, `X`, `TRUE`, `No` o vacío.
- Asistencia a catas: `1`/`0`.

## Casos concretos (person_id de la verdad)

- Dos emails, un teléfono: 50, 114, 10, 137, 147, 83, 29, 8, 148, 53, 44, 140
- Parejas que comparten email: 35 y 449, 86 y 450, 14 y 451, 130 y 452
- Email con +vinos: 9, 43, 49
- Misma persona sin clave común (cata sin email, con otro móvil): 391, 392, 393, 394, 395
- Homónimos (personas distintas): 1 y 453, 2 y 454, 3 y 455, 4 y 456, 5 y 457, 6 y 458
