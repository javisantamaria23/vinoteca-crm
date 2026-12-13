# Modelo de datos · Vinoteca El Sarmiento

**Un cliente** es una persona física que compra vino o asiste a una cata. Clientes y prospectos están en la misma tabla y se distinguen por su etapa (calculada). No se modelan hogares ni empresas.

## Diagrama

```mermaid
erDiagram
    contact ||--o{ contact_identifier : "1 a N"
    contact ||--o{ contact_source_link : "1 a N"
    contact ||--o{ interaction : "1 a N"
    contact ||--o{ consent_event : "1 a N"
    contact |o--o{ contact : "merged_into"
    contact ||--o{ contact_merge_log : "superviviente / perdedor"
    contact ||--o{ identity_review_queue : "par a revisar"
    contact_source_link }o--|| source_web_orders : "N a 1 (raw_id)"
    contact_source_link }o--|| source_pos_tickets : "N a 1 (raw_id)"
    contact_source_link }o--|| source_tasting_signups : "N a 1 (raw_id)"
    interaction }o--o| product : "N a 1"
```

## Tablas

| Tipo | Tabla | Una fila es | Clave | Campos importantes |
|---|---|---|---|---|
| Persona | `contact` | una persona | `contact_id` (lo genera el CRM y nunca cambia) | email y teléfono principales, nombre, `name_norm`, ciudad, `merged_into` |
| Persona | `contact_identifier` | una clave para reconocerla | único (`id_type`, `id_value_norm`) | email, teléfono o tarjeta, ya normalizados |
| Fuente | `source_web_orders` | una línea de pedido online | `raw_id` | `order_id`, email, nombre, teléfono, fecha aaaa-mm-dd, producto, importe, casilla de newsletter |
| Fuente | `source_pos_tickets` | una línea de ticket de tienda | `raw_id` | `ticket_id`, **tarjeta (sin email)**, teléfono, fecha dd/mm/aaaa, producto, importe con coma |
| Fuente | `source_tasting_signups` | una inscripción a una cata | `raw_id` | `signup_id`, nombre, email, móvil, ciudad, asistió, consentimiento |
| Enlace | `contact_source_link` | una fila de origen resuelta en una persona | único (`source_name`, `source_row_id`) | `match_method` (pasada 1 a 5), `match_score`, `flagged`, `flag_reason` |
| Hechos | `interaction` | algo que pasó | `interaction_id` | `contact_id`, fecha, tipo (compra online, compra en tienda, inscripción, asistencia), `purchase_ref`, producto, importe |
| Hechos | `consent_event` | un permiso dado | `consent_event_id` | `contact_id`, canal, sí/no, fuente, fecha |
| Trazabilidad | `contact_merge_log` | una fusión de dos contactos existentes | `merge_id` | perdedor, superviviente, motivo, fila que la provocó |
| Trazabilidad | `identity_review_queue` | un par "¿son la misma persona?" | `review_id` | contacto nuevo, candidato, motivo, estado |
| Activación | `segment` | una regla de audiencia | `segment_id` | `definition_json` (la regla, nunca la lista) |
| Negocio | `product` | un vino | `product_sku` | estilo, región, precio, rango de precio |

**Calculado, nunca a mano:** `v_contact_metrics` (etapa, compras, gasto, decil de valor, estilo y rango preferidos, canales, catas, consentimiento, alcanzabilidad) con fecha de referencia fija en `crm_config` (1/12/2026), para que las cifras sean reproducibles.

## Relaciones, dichas en voz alta

- Un contacto tiene muchas interacciones; cada interacción pertenece a un único contacto.
- Un contacto tiene muchos identificadores; cada identificador pertenece a un único contacto. Así una persona puede tener tres emails sin que ninguno sea su clave primaria.
- Cada fila de origen acaba, como mucho, en un contacto. Las fuentes **nunca** apuntan a un contacto directamente: solo a través de `contact_source_link`, porque esa unión es una decisión y queda registrada.
- Cuando dos contactos resultan ser la misma persona, sobrevive el más antiguo y el otro queda con `merged_into` apuntándole. No se borra nada, y el número antiguo sigue llevando a la ficha correcta. Todas las listas filtran `merged_into is null`.

## Por qué el email no es la clave primaria

La gente cambia de email (se rompería su historia), las parejas comparten uno, una persona puede tener tres, y la tienda física no lo recoge nunca. El email es un dato para **encontrar** a alguien, no su **nombre** en el sistema.

## Regla de identidad y recuentos

Orden fijo: web, catas y tienda; dentro de cada una, por fecha. Cada pedido, ticket o inscripción se decide una vez, para todas sus líneas.

| Pasada | Regla | Confianza | Acción | Filas |
|---|---|---|---|---|
| 1 | Mismo email normalizado | Alta | Fusionar | 399 |
| 2 | Sin email; mismo teléfono o tarjeta | Alta | Fusionar | 266 |
| 3 | Email nuevo; teléfono ya conocido | Media | Fusionar, añadir el email y marcar si había otro | 29 |
| 4 | Mismo nombre y ciudad, nada más en común | Baja | **No fusionar**: contacto nuevo y a revisión | 17 |
| 5 | Nada coincide | – | Contacto nuevo | 604 |
| – | Ticket sin tarjeta ni teléfono | – | Venta anónima, sin contacto | 159 |
| – | Duplicado exacto | – | Se descarta | 15 |

Total: 1.489 filas → **463 contactos**. Contra la verdad: 416 de 441 personas resueltas perfectamente (94,3 %), 4 fusiones erróneas (las 4 parejas que comparten email, todas marcadas) y 25 personas que siguen duplicadas por no compartir ningún dato.
