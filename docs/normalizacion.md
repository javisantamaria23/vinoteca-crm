# Paso 6 · Normalización: reglas y hallazgos

## Reglas (supabase/normalization.sql)

| Campo | Regla | Qué se descarta (null) |
|---|---|---|
| Email | Quitar espacios y pasar a minúsculas. **No** se quitan "+etiquetas" ni puntos | Cualquier valor sin la forma `algo@dominio.ext` |
| Teléfono | Quitar espacios, guiones, puntos y paréntesis, y el prefijo +34, 0034 o 34. Resultado `+34XXXXXXXXX` | Lo que no sea un número español de 9 cifras que empiece por 6, 7, 8 o 9 |
| Nombre | Minúsculas, sin acentos y sin espacios de más, **solo para comparar**. El original se conserva para mostrarlo | Vacíos y nombres con cifras (un teléfono escrito en el nombre) |
| Fecha | Acepta `aaaa-mm-dd` y `dd/mm/aaaa` | Fechas imposibles (31/02) y cualquier otro formato |
| Importe | Acepta `12.90` y `12,90` | Separadores de miles y texto |
| Sí/No | `Sí`, `si`, `X`, `TRUE`, `1` → sí; `No`, `0` → no | Vacío → *desconocido*, que **no** es lo mismo que "no" |
| Tarjeta | Mayúsculas y sin espacios; formato `SAR` + 5 cifras | Cualquier otro formato |

Principio: **una función que no puede interpretar un valor devuelve null, nunca lo adivina**. Hay 60 pruebas en `supabase/tests/normalization_tests.sql`, incluidos los casos feos.

¿Por qué en SQL y no en TypeScript? Los datos viven en la base de datos y la resolución de identidad también se ejecuta allí. Con una sola implementación no hay riesgo de que la web y la base de datos limpien de forma distinta.

## Hallazgos (valores nulos por campo)

Las cifras salen de la vista `v_normalization_report` y se pueden ver en directo en `/normalizacion`. Cuentan **filas** (líneas de pedido o de ticket), no pedidos.

| Fuente | Campo | Vacíos | Descartados | Qué significa | ¿Cuadra con los defectos inyectados? |
|---|---|---|---|---|---|
| Pedidos online | email | 26 | 9 | 20 pedidos sin email (26 líneas) y 6 pedidos con un email basura (9 líneas) | Sí: 20 y 6 pedidos |
| Pedidos online | teléfono | 306 | 0 | Mucha gente no da el teléfono online; todos los que llegan se pueden leer, aunque vengan en 6 formatos distintos | Sí |
| Tickets de tienda | tarjeta | 293 | 0 | La mitad de las líneas no llevan tarjeta de socio | – |
| Tickets de tienda | teléfono | 353 | 0 | – | – |
| Catas | email | 63 | 0 | Un tercio de las inscripciones no trae email | – |
| Catas | teléfono | 8 | 5 | 8 vacíos (el número se escribió en el campo del nombre) y 5 imposibles por ser demasiado cortos | Sí: 8 y 5 |
| Catas | nombre | 0 | 8 | Los 8 nombres que en realidad son un teléfono | Sí: 8 |
| Catas | fecha de inscripción | 0 | 0 | Las 10 fechas en dd/mm/aaaa se leen bien | Sí: 10 |

**Decisión:** los 8 teléfonos escritos en el campo del nombre **no** se rescatan automáticamente para usarlos como teléfono. Sería "corregir en silencio", justo lo que la guía pide evitar. Quedan como hallazgo: una persona del equipo podría revisarlos a mano.
