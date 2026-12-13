# Fase 0 · El negocio, el problema y las preguntas previas

Escrito antes de programar nada, como pide la guía técnica. El modelo final está en [modelo_de_datos.md](modelo_de_datos.md).

## 1. El negocio

**Vinoteca El Sarmiento** (nombre y datos inventados). Es una tienda de vinos de barrio en Valencia con tres vías de contacto con el cliente: la tienda física, una tienda online y catas mensuales.

## 2. Por qué necesita una única fuente de verdad (el párrafo del brief)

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
