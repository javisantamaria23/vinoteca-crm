# Paso 7 · Resolución de identidad: resultados y análisis

Código: `supabase/resolution.sql`. Se ejecuta con `select * from resolve_identities();`. Es idempotente: cada ejecución reconstruye el registro de oro desde las fuentes, y dos ejecuciones seguidas dan exactamente el mismo resultado, con los mismos `contact_id`.

## La frase en la que se apoya la entrega

> De **1.489 filas de origen**, **399 se resolvieron por email**, **266 por teléfono o tarjeta** y **29 por teléfono con un email nuevo** (19 de ellas marcadas para revisar). **17 crearon contacto pero quedaron en la cola de revisión** por coincidir en nombre y ciudad, y **604 crearon un contacto nuevo sin dudas**. Además, **159 líneas de ticket son ventas anónimas** y **15 filas son duplicados exactos**, que se descartan. Resultado: **463 contactos únicos**.

| Paso | Documentos | Filas |
|---|---|---|
| Pasada 1 · mismo email | 299 | 399 |
| Pasada 2 · sin email, mismo teléfono o tarjeta | 192 | 266 |
| Pasada 3 · email nuevo con teléfono conocido | 20 | 29 |
| Pasada 4 · nombre + ciudad: contacto nuevo y a revisión (no se fusiona) | 17 | 17 |
| Pasada 5 · contacto nuevo | 452 | 604 |
| Ventas anónimas (ticket sin tarjeta ni teléfono) | 121 | 159 |
| Duplicados exactos descartados | – | 15 |

"Documentos" son pedidos, tickets o inscripciones: todas las líneas de un documento se deciden juntas. Hay 6 fusiones entre contactos que ya existían y 20 pares en la cola de revisión.

## Comprobación contra la verdad (data/ground_truth.csv)

| Medida | Valor |
|---|---|
| Personas reales identificables | 441 |
| Resueltas perfectamente | 416 (94,3 %) |
| Repartidas en más de un contacto | 25 |
| Contactos que mezclan a dos personas | 4 |

## ¿Cuadra con los defectos inyectados? Dónde está la diferencia y por qué

- **Las 4 fusiones erróneas son las 4 parejas que comparten email.** La pasada 1 las une, como se esperaba. Todas quedan marcadas ("mismo email con otro nombre"). Es el límite conocido de usar el email como clave de búsqueda.
- **La pasada 3 (20 documentos) no son solo las 12 personas con dos emails.** Hay 3 grupos:
  - 11 de las 12 personas con dos emails. La que falta tenía sus pedidos con el segundo email afectados por el defecto "pedido sin email", así que se unió por teléfono en la pasada 2.
  - Los 3 clientes que usan "+vinos" en el email. Aunque no quitamos las etiquetas, el teléfono los une igualmente: las pasadas se complementan.
  - Clientes cuyo primer documento no tenía email (pedido como invitado, o una web procesada antes que la cata) y que después aportan uno. No se marcan, porque no hay conflicto.
- **La cola de revisión tiene 20 pares: solo 6 son la misma persona y 14 son personas distintas.** Entre ellas están los 6 homónimos que metimos a propósito y otros 8 que han salido por casualidad: con 458 personas y nombres comunes en una ciudad, coinciden nombres. **Este es el argumento para no fusionar por nombre:** 14 de cada 20 fusiones habrían sido erróneas. De los 5 casos "misma persona sin clave común" aparecen 4. El quinto tenía el teléfono escrito en el campo del nombre, así que no había nombre con el que comparar.
- **Las 25 personas repartidas en dos contactos** son el tamaño real del problema de identidad:
  - 16 compran online y en tienda, pero en la tienda solo dan la tarjeta de socio, que la web no conoce. No hay ningún dato en común. *Acción de negocio: pedir el email al dar de alta la tarjeta.*
  - 5 son los casos de catas sin email y con otro móvil (4 están en la cola de revisión).
  - 3 fueron a catas y compran en tienda con la tarjeta, sin dar el móvil.
  - 1 dio en algunos tickets solo la tarjeta y en otros solo el teléfono, sin coincidir nunca los dos en el mismo ticket.
- **Ventas anónimas: 121 tickets.** 70 son de clientes de paso. Los otros 51 son de clientes conocidos que ese día no dieron ni tarjeta ni teléfono: la venta existe, pero no se les puede atribuir.
