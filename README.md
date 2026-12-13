# Vinoteca El Sarmiento · CRM

**Web:** https://vinoteca-crm.vercel.app (sin login) · Proyecto individual de Data Driven Marketing · **Todos los datos son inventados.**

## El negocio y el problema

El Sarmiento es una vinoteca de barrio en Valencia que vende por tres vías que no se hablan entre sí: la **web** guarda a los clientes por email, el **TPV de la tienda** registra tickets con la tarjeta de socio o el teléfono (nunca el email) y las **catas** se apuntan en un formulario con nombre y móvil. La misma persona puede existir tres veces, y la tienda no sabe cuántos clientes tiene, quién compra en los dos canales, quién vino a una cata y no volvió, ni a cuántos puede escribir legalmente. Por eso manda lo mismo a todos y hace descuentos a quien compraría igual. Este CRM une las tres fuentes bajo un **identificador propio por persona**, respeta el consentimiento y convierte los datos en audiencias concretas.

## El modelo en un diagrama

```mermaid
erDiagram
    contact ||--o{ contact_identifier : "emails, teléfonos, tarjetas"
    contact ||--o{ contact_source_link : "qué filas de origen son esta persona y por qué regla"
    contact ||--o{ interaction : "compras y catas"
    contact ||--o{ consent_event : "permisos"
    contact |o--o{ contact : "merged_into (fusiones)"
    source_web_orders ||--o| contact_source_link : "0 o 1 persona"
    source_pos_tickets ||--o| contact_source_link : "0 o 1 persona"
    source_tasting_signups ||--o| contact_source_link : "0 o 1 persona"
    product |o--o{ interaction : "vino comprado"
```

El detalle está en [docs/modelo_de_datos.md](docs/modelo_de_datos.md). Las respuestas de la fase 0, escritas antes de programar, están en [docs/fase0_negocio.md](docs/fase0_negocio.md).

## La regla de identidad, en cinco líneas

1. **Mismo email** (normalizado) → misma persona. Fusión automática.
2. **Sin email, mismo teléfono o tarjeta** → misma persona. Fusión automática.
3. **Email nuevo con un teléfono ya conocido** → misma persona; se marca si ya tenía otro email.
4. **Mismo nombre y ciudad, sin nada más en común** → **no se fusiona**; va a una cola de revisión (de 20 pares, solo 6 eran la misma persona).
5. **Nada coincide** → persona nueva.

Resultado: de **1.489 filas** salen **463 clientes únicos**. 399 filas se resuelven por email, 266 por teléfono o tarjeta, 29 por teléfono con email nuevo, 17 van a revisión y 604 crean contacto. Además hay 159 líneas de ticket anónimas y 15 duplicados exactos. Comparado con la verdad de los datos inventados, el CRM resuelve bien al **94,3 %** de las personas. Análisis completo en [docs/identidad.md](docs/identidad.md).

## Las seis cifras de calidad (a 1/12/2026)

| | | |
|---|---|---|
| Clientes con email utilizable | 268 de 463 | 57,9 % |
| **Clientes con consentimiento (techo legal de cualquier campaña)** | **130 de 463** | **28,1 %** |
| Fichas duplicadas eliminadas al unificar | 90 de 553 | 16,3 % |
| Filas de origen que no se pueden atribuir a nadie | 159 de 1.489 | 10,7 % |
| Clientes sin interacción en 24 meses | 48 de 463 | 10,4 % |
| Clientes no contactables por ningún canal | 333 de 463 | 71,9 % |

**Lectura para el negocio:** la vinoteca tiene los datos de casi todos sus clientes, pero solo permiso para escribir a uno de cada cuatro. Antes que cualquier campaña, la inversión más rentable es pedir el email y el consentimiento en la tienda física, que hoy no lo hace, y en las catas.

## Activación

- **Conversión de catas** (17 personas): prospectos que fueron a una cata y nunca compraron. Es la única audiencia con descuento.
- **Top 10 % por valor** (11 personas): sin descuento, con acceso anticipado a vinos limitados.
- **Journey de segunda compra** (13 personas): se dispara a los 30 días de la primera compra sin una segunda. Tiene un 10 % de grupo de control y se mide por la tasa de segunda compra frente al control.

Además, para probar el flujo completo, se creó desde el constructor el segmento **Reactivación de inactivos** (35 personas), que se guardó, se reabrió y se exportó con el mismo número de filas. Los segmentos se guardan como reglas, se recalculan al abrirlos y se exportan con los campos mínimos. Nadie sin consentimiento puede entrar en ninguna audiencia. Ver [docs/plan_activacion.md](docs/plan_activacion.md).

## Qué construiría después

1. Capturar email y consentimiento en el TPV y en las catas, que es donde está el techo.
2. Una pantalla para resolver la cola de revisión (aceptar o rechazar cada par) y deshacer una fusión.
3. Recordatorio de reposición según el ritmo de compra de cada cliente.
4. Carga automática diaria de las fuentes, en lugar de por archivo.

## Pantallas

[Clientes](https://vinoteca-crm.vercel.app/contactos) · [Ficha de ejemplo con tres fuentes](https://vinoteca-crm.vercel.app/contactos/89) · [Segmentos](https://vinoteca-crm.vercel.app/segmentos) · [Calidad de datos](https://vinoteca-crm.vercel.app/calidad) · [Regla de identidad](https://vinoteca-crm.vercel.app/identidad) · [Normalización](https://vinoteca-crm.vercel.app/normalizacion)

## Cómo reproducirlo

Stack: Next.js + TypeScript + Tailwind en Vercel, Postgres en Supabase. Datos: `python3 scripts/generate_data.py` (semilla fija). En el SQL Editor de Supabase, en este orden: `supabase/schema.sql`, `seed_sources.sql`, `normalization.sql` (y `tests/normalization_tests.sql`), `resolution.sql`, `metrics.sql`, `segments.sql`, `quality.sql`. La web lee con la clave pública de solo lectura; la única escritura permitida es guardar un segmento.

## Documentos de la entrega

- [Modelo de datos](docs/modelo_de_datos.md) ([PDF de una página](docs/pdf/modelo_de_datos.pdf)) · [Fase 0: negocio y preguntas previas](docs/fase0_negocio.md)
- [Plan de activación](docs/plan_activacion.md) ([PDF](docs/pdf/plan_activacion.pdf))
- [AI log](docs/ai_log.md) ([PDF](docs/pdf/ai_log.pdf)): uso de IA declarado, errores detectados y decisiones
- Detalle técnico: [normalización](docs/normalizacion.md) · [identidad](docs/identidad.md) · [calidad](docs/calidad.md) · [defectos inyectados en los datos](data/defectos_inyectados.md)
