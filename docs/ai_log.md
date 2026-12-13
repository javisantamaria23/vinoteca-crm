# AI log

**Herramienta:** Claude (Anthropic), en todo el proyecto: diseño del modelo, código (SQL y Next.js), generación de los datos inventados y redacción de la documentación. Trabajé paso a paso, siguiendo las fases de la guía técnica: en cada paso revisaba el resultado y la IA lo comprobaba contra datos antes de seguir.

## 1. Lo que pedí y salió bien a la primera
La app vacía desplegada en Vercel, el esquema SQL (probado ejecutándolo dos veces seguidas antes de llevarlo a Supabase), las funciones de normalización con sus 60 pruebas y las pantallas de lista y ficha.

## 2. Lo que la IA hizo mal con total seguridad, y cómo se detectó
- **Una regla de identidad imposible.** El primer modelo comparaba "nombre + ciudad" en la pasada 4, pero el formulario de catas no tenía ciudad y los tickets no tienen nombre. Se vio al revisar, fuente por fuente, qué columnas existían de verdad.
- **El generador de datos falseaba su propia verdad.** 2 de las 12 personas "con dos emails" nunca usaban el segundo, y un mismo pedido podía recibir dos defectos a la vez, así que la lista de defectos no cuadraba con los CSV. Se detectó contando los defectos en los archivos con un script aparte, sin fiarse de lo que el generador decía haber hecho.
- **La rutina de identidad tiraba datos en silencio.** La regla de "ticket anónimo" se aplicaba también a las catas: una inscripción con nombre pero sin datos de contacto válidos desaparecía y se contaba como venta anónima. Se detectó porque uno de los 5 casos de prueba sembrados a propósito no aparecía en ningún contacto. **Sin la "verdad" guardada aparte no lo habríamos visto nunca**: las cifras parecían razonables.
- **Una etiqueta engañosa.** La pasada 3 marcaba como "mismo teléfono con otro email" casos en los que el contacto no tenía ningún email. Se vio revisando esos casos uno a uno.
- **Código para otra versión de Next.js.** La primera página no compilaba con Next.js 16 (los datos tienen que ir dentro de `<Suspense>`). Se corrigió leyendo la documentación de la versión instalada.

## 3. Lo que decidí o corregí yo
- **No fusionar por nombre.** La IA dejaba la pasada 4 como "fusión de baja confianza". La convertí en una cola de revisión. Los datos me dieron la razón: de 20 pares con mismo nombre y ciudad, solo 6 eran la misma persona.
- **No quitar "+etiquetas" ni puntos de los emails**: prefiero un duplicado a mezclar a dos personas.
- **El consentimiento va dentro de la consulta** (`v_audience_base`), no como casilla en la pantalla.
- **Seguridad:** RLS activado con solo lectura pública. La única escritura posible es guardar un segmento, y la base de datos la valida.
- **Una fecha de referencia fija** (1/12/2026) para que las cifras no cambien mientras se corrige.
- Una casilla de consentimiento sin marcar **no** cuenta como una baja.

## 4. Algo que ahora entiendo y antes no
*(Escríbelo tú con tus palabras. Una propuesta:)* Que la parte difícil de un CRM no es guardar los datos, sino decidir cuándo dos filas son la misma persona, y que esa decisión hay que poder medirla. Sin la verdad de los datos inventados, un 94 % de acierto y un 70 % me habrían parecido igual de "bien".
