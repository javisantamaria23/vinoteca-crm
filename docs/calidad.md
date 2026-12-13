# Paso 10 · Panel de calidad de datos

Cifras en directo en `/calidad`. El SQL está en `supabase/quality.sql` (vista `v_data_quality`). Fecha de referencia: 1/12/2026.

| Cifra | Valor | Total | % | Qué debería hacer la vinoteca |
|---|---|---|---|---|
| Clientes con un email utilizable | 268 | 463 | 57,9 % | Pedir el email en la tienda al dar de alta o usar la tarjeta |
| Clientes con consentimiento y email válido | 130 | 463 | 28,1 % | Casilla de consentimiento en el TPV y en las catas |
| Fichas duplicadas eliminadas al unificar | 90 | 553 | 16,3 % | Es lo que aporta el CRM desde el primer día |
| Filas de origen sin atribuir a nadie | 159 | 1.489 | 10,7 % | Ofrecer algo a cambio de identificarse en caja |
| Clientes sin interacción en 24 meses | 48 | 463 | 10,4 % | Reactivación con fecha de fin, y suprimir a quien no responda |
| Clientes no contactables por ningún canal | 333 | 463 | 71,9 % | Captura de identidad y de permiso |

## Cómo se calcula cada una

1. **Email utilizable:** contactos vivos (no fusionados) con `email_norm` no nulo, es decir, un email que pasó la normalización.
2. **Consentimiento:** contactos con un evento de consentimiento de email y un email válido. Es la misma condición que `v_audience_base`, la puerta de entrada de todas las audiencias.
3. **Duplicados eliminados:** se suman los "clientes" que contaría cada fuente por su cuenta (web: emails o teléfonos distintos; tienda: tarjetas o teléfonos distintos; catas: email, teléfono o nombre) = 553. Unificados quedan 463. La diferencia, 90, son personas contadas más de una vez.
4. **Filas sin atribuir:** filas de origen sin enlace a ningún contacto, sin contar los duplicados exactos (que no son información perdida). Son tickets sin tarjeta ni teléfono.
5. **Base dormida:** contactos cuya última interacción, de cualquier tipo y fuente, es anterior al 1/12/2024.
6. **No contactables:** el único canal con permiso es el email, así que es el total menos los de la cifra 2.

## La cifra para el vídeo

> **Solo 130 de 463 clientes (28 %) se pueden contactar legalmente.** La vinoteca tiene los datos de casi todos, pero no el permiso. Antes que cualquier campaña, la inversión más rentable es pedir el consentimiento en la tienda física, que hoy no lo hace, y en las catas.
