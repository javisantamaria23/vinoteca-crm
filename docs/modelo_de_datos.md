# Paso 2 · Negocio, problema y modelo de datos (versión revisada)

## 1. El negocio

**Vinoteca El Sarmiento** (nombre y datos inventados). Es una tienda de vinos de barrio en Valencia con tres vías de contacto con el cliente: la tienda física, una tienda online y catas mensuales.

## 2. Por qué necesita una única fuente de verdad

> La Vinoteca El Sarmiento vende por tres vías que no se hablan entre sí. La tienda online guarda a sus clientes por email, el TPV de la tienda física registra tickets con la tarjeta de socio o el teléfono, y las catas se apuntan en un formulario con nombre y móvil. El resultado es que la misma persona puede existir tres veces y la tienda no sabe cuántos clientes tiene de verdad. Hoy no puede saber quién compra en la tienda pero nunca online, quién vino a una cata y no volvió a comprar, ni a cuántos de sus compradores tiene permiso para escribir. Por eso envía la misma newsletter a todo el mundo, hace descuentos a sus mejores clientes, que habrían comprado igual, y no puede avisar a nadie cuando lleva tiempo sin reponer su vino de siempre. Un CRM con un identificador único por persona le permite contar bien su base, respetar el consentimiento y activar audiencias concretas: convertir a los asistentes a catas, recuperar a quien deja de comprar y premiar a los mejores clientes sin regalar margen.

## 3. Las cuatro preguntas de la fase 0

1. **¿Qué es un cliente?** Una persona física que compra vino o asiste a una cata. No modelamos hogares ni empresas. Si una pareja comparte un email, lo tratamos como un caso de calidad de datos y lo contamos, pero no creamos una entidad "hogar".
2. **¿Qué tres fuentes hay y qué identificador trae cada una?**

   | Fuente | Su identificador | Email | Teléfono | Nombre | Ciudad | Otros |
   |---|---|---|---|---|---|---|
   | Pedidos online | `order_id` + `line_no` | Sí (casi siempre) | A veces | Sí | Sí (envío) | Casilla de newsletter |
   | Tickets de tienda (TPV) | `ticket_id` + `line_no` | **Nunca** | A veces | No | No | Nº de tarjeta de socio (a veces) |
   | Inscripciones a catas | `signup_id` | A veces | Sí | Sí | Sí | Casilla de consentimiento, asistió sí/no |

3. **¿Qué queremos saber que hoy no sabemos?** Cuántas personas reales hay, quién compra por los dos canales, su estilo de vino y su rango de precio preferidos, cuándo compró por última vez y si le podemos escribir.
4. **¿A qué audiencia escribiría mañana?** A quien asistió a una cata, dio su consentimiento y nunca ha comprado.

## 4. Diagrama

```mermaid
erDiagram
    contact ||--o{ contact_identifier : "se reconoce por"
    contact ||--o{ contact_source_link : "resuelve"
    contact ||--o{ interaction : "hace"
    contact ||--o{ consent_event : "da o retira"
    contact |o--o{ contact : "merged_into"
    contact_source_link }o--|| source_web_orders : "fila de origen"
    contact_source_link }o--|| source_pos_tickets : "fila de origen"
    contact_source_link }o--|| source_tasting_signups : "fila de origen"
    interaction }o--o| product : "si es compra"
    identity_review_queue }o--|| contact : "candidato"
```

## 5. Tablas

### 5.1 Persona
**contact**: una fila por persona, cliente o prospecto.
`contact_id` (clave primaria que genera el CRM y que nunca cambia), `email_norm` (email principal), `phone_norm` (teléfono principal), `first_name`, `last_name`, `name_norm` (solo para comparar), `city`, `merged_into` (apunta al contacto superviviente si este se fusionó), `created_at`.

**contact_identifier**: todas las claves con las que reconocemos a una persona. `contact_id`, `id_type` (email, teléfono, tarjeta), `id_value_norm`, `source_name`, `first_seen_at`. Restricción única en (`id_type`, `id_value_norm`).
*Por qué existe:* una persona puede tener tres emails. Si solo guardáramos uno en `contact`, el segundo email no serviría para reconocerla la próxima vez que aparezca. Así ningún identificador de origen es la clave primaria, pero todos sirven para encontrar a la persona.

### 5.2 Fuentes en bruto (tal como llegan; nunca se limpian en su sitio)
- **source_web_orders**: una línea de pedido online. `order_id`, `line_no`, `customer_email`, `customer_name`, `phone`, `ordered_at` (aaaa-mm-dd), `product_sku`, `qty`, `amount_eur`, `shipping_city`, `newsletter_optin`.
- **source_pos_tickets**: una línea de ticket de tienda. `ticket_id`, `line_no`, `loyalty_card`, `phone`, `sold_at` (dd/mm/aaaa), `product_sku`, `qty`, `amount_eur`. Sin email.
- **source_tasting_signups**: una inscripción a una cata. `signup_id`, `full_name`, `email`, `mobile`, `city`, `tasting_name`, `tasting_date`, `signed_up_on`, `attended`, `consent_checkbox`.

### 5.3 Enlace, hechos y consentimiento
- **contact_source_link**: qué fila de qué fuente se convirtió en qué persona y con qué regla. `link_id`, `contact_id`, `source_name`, `source_row_id`, `match_method` (pasada 1 a 5), `match_score`, `flagged` (sí/no), `linked_at`. Única en (`source_name`, `source_row_id`): una fila de origen acaba como mucho en un contacto.
- **interaction**: una cosa que pasó. `interaction_id`, `contact_id`, `occurred_at`, `type` (compra_online, compra_tienda, inscripcion_cata, asistencia_cata), `purchase_ref` (el `order_id` o `ticket_id`), `product_sku`, `qty`, `amount_eur`, `channel`, `source_name`, `source_row_id`.
- **consent_event**: cada vez que alguien da o retira un permiso. `consent_event_id`, `contact_id`, `channel` (email), `granted` (sí/no), `source_name`, `source_row_id`, `captured_at`.
- **identity_review_queue**: candidatos de la pasada 4, que **no** se fusionan. `review_id`, `source_name`, `source_row_id`, `candidate_contact_id`, `reason`, `status` (pendiente, aceptado, rechazado).
- **segment**: la definición, no las filas. `segment_id`, `name`, `description`, `definition_json`, `created_at`.

### 5.4 Capa propia de la vinoteca
- **product**: catálogo. `product_sku`, `name`, `wine_style` (tinto, blanco, rosado, espumoso, generoso), `region`, `price_eur`, `price_band` (menos de 10 €, 10 a 20 €, 20 a 40 €, más de 40 €).
- **contact_metrics** (vista calculada; nada se escribe a mano): `lifecycle_stage`, `first_purchase_at`, `last_purchase_at`, `days_since_last_purchase`, `purchases_total`, `purchases_12m`, `spend_12m_eur`, `spend_total_eur`, `value_decile`, `preferred_style`, `preferred_price_band`, `channels_used` (online, tienda o ambos), `tastings_attended`, `last_interaction_at`, `consent_email` (estado actual), `consent_date`, `email_reachable`.

Reglas de cálculo:
- Una **compra** es un `purchase_ref` distinto, no una línea. Un pedido con 3 botellas es una compra.
- Las catas **no** cuentan como compra para el ciclo de vida, aunque sean de pago: queremos medir si alguien compra vino.
- `value_decile` se calcula sobre el gasto de los últimos 12 meses, solo entre quienes han comprado en ese periodo.
- `preferred_style` y `preferred_price_band` son los de mayor gasto acumulado del contacto.

## 6. Cómo se relacionan (dicho en voz alta)
- Un contacto tiene muchas interacciones. Cada interacción pertenece a un único contacto.
- Un contacto tiene muchos identificadores (emails, teléfonos, tarjetas). Cada identificador pertenece a un único contacto.
- Un contacto tiene muchos enlaces a fuentes. Cada fila de origen acaba, como mucho, en un contacto.
- Las tablas de origen nunca apuntan directamente a un contacto. Solo se unen a través de `contact_source_link`, porque esa unión es una decisión y queda registrada.
- Un contacto fusionado no se borra: se queda con `merged_into` apuntando al superviviente. Todas las listas filtran `merged_into is null`.

## 7. Ciclo de vida (calculado, se evalúa en este orden)
| Estado | Regla |
|---|---|
| prospecto | Nunca ha comprado (por ejemplo, solo vino a una cata) |
| inactivo | Ha comprado, pero la última compra fue hace más de 9 meses |
| recurrente | 2 o más compras y la última hace 9 meses o menos |
| nuevo | 1 sola compra, hace 9 meses o menos |

## 8. Consentimiento y alcanzabilidad
- Se recoge en la casilla de newsletter de la web y en la casilla del formulario de catas. La tienda física no lo recoge, y eso es un hallazgo que justifica la "captura de identidad".
- Una casilla sin marcar **no** es una retirada: simplemente no genera evento. El estado actual es el del evento más reciente de ese contacto. Sin ningún evento, no hay consentimiento.
- **Regla de exclusión:** nadie entra en un segmento de email si no tiene consentimiento vigente y un `email_norm` válido. El filtro está en la consulta de base, no es una opción de la interfaz.
- Un consentimiento de hace más de 24 meses se marca para re-permiso.
- El único canal activable es el email. Quien no tenga email con consentimiento es "no alcanzable", y se cuenta en el panel de calidad.

## 9. Regla de identidad

Las filas se procesan en un orden fijo: primero pedidos online (la fuente más rica), después catas y por último tickets de tienda; dentro de cada fuente, por fecha. Cada fila se compara con los contactos que ya existen, pasada por pasada, y se queda en la primera que encaja.

| Pasada | Regla | Confianza | Acción |
|---|---|---|---|
| 1 | El email normalizado ya existe | Alta | Fusionar automáticamente |
| 2 | La fila no trae email y su teléfono o su tarjeta de socio ya existen | Alta | Fusionar automáticamente |
| 3 | La fila trae un email nuevo, pero su teléfono ya existe en otro contacto | Media | Fusionar, añadir el email como identificador secundario y marcar |
| 4 | Mismo nombre normalizado y misma ciudad, sin email ni teléfono en común | Baja | **No fusionar.** Se crea contacto nuevo y el par va a la cola de revisión |
| 5 | No encaja con nada | Ninguna | Contacto nuevo, y se cuenta |

Reglas adicionales:
- Una fila resuelta en una pasada no se vuelve a evaluar. Cada resolución deja una fila en `contact_source_link`; sin enlace no hay fusión.
- **Tickets anónimos:** un ticket sin tarjeta ni teléfono no se puede atribuir a nadie. No crea contacto: se cuenta como venta anónima en el panel de calidad.
- **Fusión entre dos contactos existentes:** si una fila trae el email de un contacto A y el teléfono de otro contacto B, sobrevive el `contact_id` más antiguo y el otro queda con `merged_into`. Sus interacciones e identificadores pasan al superviviente.
- **Email compartido:** si el mismo email llega con dos nombres claramente distintos, se fusiona por la pasada 1 pero se marca (`flagged`) y se cuenta. Es el límite conocido de usar el email como clave de búsqueda.
- **Normalización de Gmail:** no quitamos puntos ni "+etiquetas". Preferimos dejar a alguien duplicado antes que fusionar a dos personas distintas.
- El proceso es idempotente: ejecutarlo dos veces no crea contactos duplicados.

## 10. Activación (adelanto; se concreta en el paso 9)
- **Segmento A · Conversión de catas:** prospecto, con consentimiento, ha asistido a al menos una cata y nunca ha comprado. Es la única audiencia donde se justifica un descuento.
- **Segmento B · Top 10% por valor:** decil 10 de gasto en 12 meses y con consentimiento. Acceso anticipado a vinos de producción limitada, sin descuento.
- **Journey · Segunda compra:** se dispara cuando se cumplen 30 días desde la primera compra sin una segunda. Entran los contactos en estado "nuevo" con consentimiento. Se excluye a quien ya ha recibido el journey y a quien no tiene email válido. Grupo de control: un 10% de los que entran, elegido de forma fija a partir del `contact_id`, que no recibe nada. Se mide la tasa de segunda compra a 60 días en cada grupo.
