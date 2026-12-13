# Plan de activación

Las audiencias se definen como reglas en la tabla `segment` y se calculan en vivo (`supabase/segments.sql`). Ninguna puede incluir a quien no haya dado su consentimiento de email o no tenga un email válido: el filtro está en la vista `v_audience_base`, no en la interfaz. Cifras a fecha de referencia 1/12/2026.

## Segmento A · Conversión de catas

- **Condición en los datos:** prospecto (nunca ha comprado), ha asistido al menos a una cata, con consentimiento.
- **Qué hacemos:** email al día siguiente de la cata con los vinos que se probaron y un 10 % en su primer pedido online. Es la **única audiencia donde se justifica un descuento**: todavía no es cliente y ya ha mostrado interés.
- **Tamaño:** 17 personas. Otras 37 cumplen la regla pero no dieron permiso. *Acción: pedir el consentimiento en la propia cata, con un código QR.*
- **Cómo sabremos si funciona:** % que hace su primera compra en los 30 días siguientes.

## Segmento B · Top 10 % por valor

- **Condición en los datos:** decil 10 de gasto en los últimos 12 meses, con consentimiento.
- **Qué hacemos:** **sin descuento**. Acceso anticipado 48 horas a vinos de producción limitada y reserva de plaza en las catas. No cuesta margen y protege la relación con los clientes que más aportan.
- **Tamaño:** 11 personas. Otras 17 cumplen la regla sin consentimiento.
- **Cómo sabremos si funciona:** retención del segmento (siguen comprando en los 6 meses siguientes) y gasto medio frente al mismo periodo del año anterior.

## Journey · Segunda compra (especificado como disparador)

| | |
|---|---|
| **Evento que lo dispara** | Han pasado 30 días desde la primera compra (online o en tienda) y no hay una segunda |
| **Quién entra** | Clientes en etapa "nuevo", con exactamente 1 compra, hecha hace entre 30 y 60 días, y con consentimiento |
| **Quién se excluye** | Quien no tenga consentimiento o email válido (siempre); quien haga una segunda compra (sale en cuanto compra); quien ya recibió este journey |
| **Mensajes** | Día 30: recomendación basada en su primera compra (mismo estilo, rango de precio parecido). Día 45: invitación a la próxima cata. Se para en cuanto compra |
| **Grupo de control** | Un 10 % fijo de quienes entran, elegido de forma estable a partir del nº de cliente (`control_group()`). No recibe nada |
| **Cómo sabremos si funciona** | Tasa de segunda compra a 60 días en el grupo de envío frente al de control. La diferencia es el efecto real del journey, no lo que habría pasado igualmente |

Tamaño hoy: 13 personas (otras 36 cumplen la regla sin consentimiento). **Limitación honesta:** con cohortes tan pequeñas, una sola no permite conclusiones. Hay que acumular varios meses antes de comparar los grupos.

## Extra · Reactivación de inactivos (creado con el constructor)

Clientes con permiso cuya última compra fue hace más de 9 meses: **35 personas** (96 más sin permiso). Campaña con **parada definida**: dos envíos en 60 días, y a quien no abra ni compre se le **suprime** de las campañas de reactivación. Se creó desde `/segmentos/nuevo` para probar el flujo completo: definir, guardar, reabrir y exportar (35 filas, igual que en pantalla).

## Lo que dicen estos números al negocio

En todas las audiencias hay **más personas excluidas por falta de consentimiento que dentro**. El techo de cualquier campaña de la vinoteca no es la base de datos, es el permiso. La acción más rentable es recoger el consentimiento en los puntos donde hoy se pierde: la tienda física (no lo pide) y las catas.

## Exportación

Cada segmento se descarga en CSV con solo los campos que necesita una campaña de email: nº de cliente, nombre de pila, email, estilo y rango de precio preferidos (y el grupo, en el journey). Se excluyen a propósito el teléfono (no hay consentimiento para ese canal), la ciudad, los importes y el historial: una herramienta de envío no los necesita, y cada campo de más es un riesgo si el archivo se pierde.
