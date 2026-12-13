# Modelo de datos · Vinoteca El Sarmiento

**Un cliente** es una persona física que compra vino o asiste a una cata. Clientes y prospectos comparten tabla y se distinguen por su etapa, que se calcula. **Identificador:** `contact_id`, lo genera el CRM y nunca cambia. El email, el teléfono y la tarjeta sirven para *encontrar* a alguien, pero no son su clave: la gente cambia de email, las parejas lo comparten y la tienda no lo pide.

```mermaid
erDiagram
    contact ||--o{ contact_identifier : "1 a N"
    contact ||--o{ contact_source_link : "1 a N"
    contact ||--o{ interaction : "1 a N"
    contact ||--o{ consent_event : "1 a N"
    contact |o--o{ contact : "merged_into"
    contact ||--o{ contact_merge_log : "superviviente / perdedor"
    contact ||--o{ identity_review_queue : "par a revisar"
    source_web_orders ||--o| contact_source_link : "1 fila a 0 o 1 enlace"
    source_pos_tickets ||--o| contact_source_link : "1 fila a 0 o 1 enlace"
    source_tasting_signups ||--o| contact_source_link : "1 fila a 0 o 1 enlace"
    product |o--o{ interaction : "1 vino en N compras"
```

| Tabla | Una fila es | Clave | Por qué existe |
|---|---|---|---|
| `contact` | una persona | `contact_id` | El registro de oro. `merged_into` apunta al superviviente si se fusionó |
| `contact_identifier` | un email, teléfono o tarjeta de la persona | único (tipo, valor) | Una persona puede tener varios; ninguno puede ser de dos personas |
| `source_web_orders` · `source_pos_tickets` · `source_tasting_signups` | una línea de pedido · de ticket · una inscripción, **tal como llegó** | `raw_id` | Las fuentes no se limpian nunca. La tienda no trae email |
| `contact_source_link` | qué fila de origen es qué persona y **por qué regla** | único (fuente, fila) | Permite responder "¿por qué son la misma?" y deshacer una fusión |
| `interaction` | una compra o una cata, con fecha | `interaction_id` | Toda la historia apunta al `contact_id` |
| `consent_event` | un permiso dado, con fecha y fuente | `consent_event_id` | El consentimiento es un hecho, no una casilla |
| `contact_merge_log` · `identity_review_queue` | una fusión hecha · una duda sin fusionar | `merge_id` · `review_id` | Trazabilidad |
| `segment` · `product` | una regla de audiencia (JSON) · un vino | `segment_id` · `product_sku` | El segmento guarda la regla, no la lista. El vino da el estilo y el rango de precio |

**Relaciones:** un contacto tiene muchas interacciones, identificadores y enlaces; cada fila de origen acaba como mucho en un contacto. Las fuentes nunca apuntan a un contacto directamente, solo a través del enlace, porque la unión es una decisión y queda registrada. Al fusionar, sobrevive el contacto más antiguo y el otro queda apuntándole: no se borra nada y el número antiguo sigue funcionando. **Calculado, nunca a mano** (`v_contact_metrics`, a fecha fija 1/12/2026): etapa, recencia, frecuencia, gasto, decil de valor, estilo y rango preferidos, consentimiento y alcanzabilidad.

**Regla de identidad.** Orden fijo: web, catas y tienda; dentro de cada una, por fecha. Cada pedido, ticket o inscripción se decide una vez para todas sus líneas.

| Pasada | Regla | Confianza | Acción | Filas |
|---|---|---|---|---|
| 1 | Mismo email normalizado | Alta | Fusionar | 399 |
| 2 | Sin email; mismo teléfono o tarjeta | Alta | Fusionar | 266 |
| 3 | Email nuevo; teléfono ya conocido | Media | Fusionar y marcar si ya había otro email | 29 |
| 4 | Mismo nombre y ciudad, nada más en común | Baja | **No fusionar**: contacto nuevo y a revisión | 17 |
| 5 | Nada coincide | – | Contacto nuevo | 604 |
| – | Ticket sin tarjeta ni teléfono · duplicado exacto | – | Sin contacto · descartado | 159 · 15 |

1.489 filas → **463 contactos**. Contra la verdad de los datos inventados: 416 de 441 personas resueltas perfectamente (94,3 %), 4 fusiones erróneas (las 4 parejas que comparten email, todas marcadas) y 25 personas que siguen duplicadas porque no comparten ningún dato. De los 20 pares que van a revisión, solo 6 eran la misma persona.
