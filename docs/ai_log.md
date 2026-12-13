# AI log

**Herramienta:** Claude (Anthropic), en todo el proyecto: diseño del modelo, código (SQL y Next.js), generación de los datos inventados y redacción de la documentación. Trabajé paso a paso, siguiendo las fases de la guía técnica, sin pasar a la siguiente hasta comprobar la anterior en la web publicada.

## 1. Lo que pedí y salió bien a la primera
La app vacía desplegada en Vercel, el esquema SQL (probado ejecutándolo dos veces seguidas antes de llevarlo a Supabase), las funciones de normalización con sus 60 pruebas y las pantallas de lista y ficha.

## 2. Lo que la IA hizo mal con total seguridad, y cómo se detectó
- **Una regla de identidad imposible.** El primer modelo comparaba "nombre + ciudad" en la pasada 4, pero el formulario de catas no tenía ciudad y los tickets no tienen nombre. Se vio al revisar, fuente por fuente, qué columnas existían de verdad.
- **El generador de datos falseaba su propia verdad.** 2 de las 12 personas "con dos emails" nunca usaban el segundo, y un mismo pedido podía recibir dos defectos a la vez, así que la lista de defectos no cuadraba con los CSV. Se detectó contando los defectos en los archivos con un script aparte, sin fiarse de lo que el generador decía haber hecho.
- **La rutina de identidad tiraba datos en silencio.** La regla de "ticket anónimo" se aplicaba también a las catas: una inscripción con nombre pero sin datos de contacto válidos desaparecía y se contaba como venta anónima. Se detectó porque uno de los 5 casos de prueba sembrados a propósito no aparecía en ningún contacto. **Sin la "verdad" guardada aparte no lo habríamos visto nunca**: las cifras parecían razonables.
- **Una etiqueta engañosa.** La pasada 3 marcaba como "mismo teléfono con otro email" casos en los que el contacto no tenía ningún email. Se vio revisando esos casos uno a uno.
- **Un diagrama con la cardinalidad mal.** El diagrama del modelo dibujaba la relación entre el enlace y cada fuente como "muchos a uno", como si una fila de origen pudiera acabar en varias personas. La base de datos lo impide (restricción única). Se detectó en la revisión final contra el brief, que dice literalmente que una fila de origen se resuelve como mucho en un contacto.
- **Código para otra versión de Next.js.** La primera página no compilaba con Next.js 16 (los datos tienen que ir dentro de `<Suspense>`). Se corrigió leyendo la documentación de la versión instalada.

## 3. Lo que hice yo y lo que decidí
- **Elegí el negocio** y el método: un paso cada vez, sin avanzar hasta comprobarlo.
- **Pedí a la IA que criticara su propio modelo antes de escribir código.** De esa revisión salieron los dos primeros errores del punto 2.
- **Monté la infraestructura a mano:** las cuentas de GitHub, Vercel y Supabase, el proyecto de base de datos, las variables de entorno y la ejecución de cada script SQL en Supabase.
- **Acepté, después de entenderlas, estas decisiones de diseño:**
  - la pasada 4 (nombre y ciudad) no fusiona, va a revisión; los datos lo confirman, porque de 20 pares solo 6 eran la misma persona;
  - no se quitan "+etiquetas" ni puntos de los emails, porque prefiero un duplicado a mezclar a dos personas;
  - el consentimiento va dentro de la consulta (`v_audience_base`), no como casilla en pantalla;
  - una casilla de consentimiento sin marcar **no** cuenta como una baja;
  - la web solo puede leer (RLS), y la única escritura es guardar un segmento, que la base de datos valida;
  - las cifras usan una fecha de referencia fija (1/12/2026), para que no cambien mientras se corrige.
- **Pedí una revisión final** de todo el trabajo contra el brief y la guía. Encontró el error del diagrama y varios detalles de la web en móvil.

## 4. Algo que ahora entiendo y antes no
Empecé pensando que un CRM era básicamente una base de datos con los clientes. Montándolo paso a paso, sin saber programar, vi que lo difícil no es guardar los datos, sino decidir cuándo dos filas son la misma persona. Lo que más me sorprendió fue lo del nombre: de 20 parejas que se llamaban igual y vivían en la misma ciudad, solo 6 eran la misma persona. Y la otra sorpresa fue que la vinoteca tiene datos de casi todos sus clientes, pero solo puede escribir legalmente al 28 %. El límite no estaba en los datos, sino en el permiso.
