# Notas para el AI log (borrador; se redacta al final en el paso 11)

Herramienta usada: Claude (Anthropic), para diseñar, escribir código y revisar.

## Lo que pedí y salió bien a la primera
- Crear la app Next.js y desplegarla vacía en Vercel.
- El esquema SQL a partir del modelo: se probó en un Postgres local, ejecutándolo dos veces seguidas, antes de llevarlo a Supabase.

## Lo que la IA hizo mal con total seguridad, y cómo se detectó
- **El primer modelo de datos tenía una regla de identidad imposible de aplicar.** La pasada 4 comparaba "nombre + ciudad", pero el formulario de catas no recogía la ciudad y los tickets de tienda no tienen nombre. Lo detecté al pedir una revisión crítica del modelo, comprobando qué columnas tenía cada fuente. Solución: añadir la ciudad al formulario de catas.
- **El primer modelo perdía emails.** Guardaba un solo email por persona, así que el segundo email de alguien no servía para reconocerle después. Solución: la tabla `contact_identifier`.
- **Contaba como clientes los tickets en efectivo sin tarjeta ni teléfono.** Eso habría inflado la base con "clientes" que no existen. Ahora se cuentan como ventas anónimas.
- **Código escrito para otra versión de Next.js.** La página de prueba no compilaba: Next.js 16 con Cache Components exige que la lectura de datos vaya dentro de `<Suspense>`. Se detectó porque `npm run build` falló antes de subir nada, y se corrigió leyendo la documentación de la versión instalada.
- **Variables de entorno.** La primera comprobación de la web publicada mostraba "Falta configurar la conexión", aunque las variables ya estaban puestas en Vercel. Las `NEXT_PUBLIC_` se fijan al compilar, y el redeploy todavía no había terminado. Un minuto después ya funcionaba.

- **El generador de datos falseaba su propia "verdad".** En la primera versión, 2 de las 12 personas "con dos emails" no usaban nunca el segundo email, porque compraban sobre todo en la tienda. Además, un pedido podía recibir a la vez el defecto "email inválido" y el de "sin email", con lo que el recuento de defectos no cuadraba. Se detectó contando los defectos en los CSV con un script independiente, en lugar de fiarse de la lista que imprimía el generador.
- **Demasiados datos para el método de carga.** La primera versión generaba 3.500 filas y un SQL de casi 500 KB, demasiado para pegarlo en el SQL Editor. Se redujo a unas 1.500 filas manteniendo todos los defectos.

## Decisiones tomadas por mí
- Seguridad (RLS): activada en todas las tablas, con una política de solo lectura para el visitante anónimo. No se desactivó, aunque los datos sean inventados, porque la web es pública y nadie debe poder escribir desde fuera.
- No quitar puntos ni "+etiquetas" de los Gmail: es preferible un duplicado a fusionar a dos personas distintas.
- La normalización se hace en SQL, no en TypeScript, para que haya una sola implementación junto a los datos. Las pruebas son SQL (`supabase/tests/normalization_tests.sql`).
- Los teléfonos escritos en el campo del nombre no se rescatan automáticamente: sería corregir en silencio.
- **Descripción engañosa de la pasada 3.** La primera versión marcaba todas las coincidencias de la pasada 3 como "mismo teléfono con un email distinto", también cuando el contacto no tenía ningún email (por ejemplo, un pedido como invitado que después aporta su email). Se vio al revisar uno a uno los casos de la pasada 3 contra la verdad. Ahora solo se marca cuando hay un email anterior distinto.
- **La rutina tiraba en silencio una inscripción a cata.** La regla de "venta anónima" (sin email, teléfono ni tarjeta → no es nadie) se aplicaba a todas las fuentes, no solo a los tickets. Una inscripción con nombre pero sin datos de contacto válidos desaparecía, y se contaba como "ticket anónimo". Se detectó porque uno de los 5 casos de prueba "misma persona sin clave común" no aparecía en ningún contacto. Ahora esa inscripción crea su contacto con el nombre.
