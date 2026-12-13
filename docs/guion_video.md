# Guion del vídeo (3 minutos)

Compartes pantalla con la web abierta en https://vinoteca-crm.vercel.app. Ensáyalo una vez con cronómetro.

## 0:00 – 0:20 · El negocio y el problema (pantalla: inicio)
"La Vinoteca El Sarmiento vende en tienda, en su web y en catas. Cada canal guarda a sus clientes a su manera: la web por email, la tienda por tarjeta o teléfono, y las catas por nombre y móvil. Por eso no sabe cuántos clientes tiene ni a quién puede escribir. Este CRM une las tres fuentes con un identificador propio por persona."

## 0:20 – 1:10 · Un cliente con tres fuentes (pantalla: /contactos/89)
- "Esta es Mónica, cliente número 89. El número lo genera el CRM: no es su email ni su teléfono."
- Baja hasta la **cronología**: "Aquí están juntas sus compras online, sus compras en tienda y la cata a la que se apuntó."
- Baja hasta **Filas de origen**: "Y aquí, cada fila tal como llegó y la regla que la unió. Los tickets de la tienda no traen email: se unieron por su teléfono, que en la web aparece escrito de otra forma."
- Arriba: "Etapa, gasto, decil de valor y estilo preferido se calculan solos. Y tiene consentimiento, así que puede entrar en campañas."

## 1:10 – 2:10 · La regla de identidad, de memoria (cierra el código; pantalla: /identidad)
Dilo con tus palabras:
1. "Primero, el mismo email normalizado: es la misma persona."
2. "Si no hay email, el mismo teléfono o la misma tarjeta de socio."
3. "Si llega un email nuevo con un teléfono que ya conozco, la uno, pero la marco si ya tenía otro email."
4. "Si solo coinciden nombre y ciudad, **no la fusiono**: la mando a una cola de revisión. Y los datos me dan la razón: de 20 pares así, solo 6 eran la misma persona. Si fusionara por nombre, me equivocaría 14 de cada 20 veces."
5. "Si no coincide nada, es una persona nueva."
- Remate: "El email no es la clave porque la gente lo cambia, las parejas lo comparten y la tienda no lo pide. De hecho, mis 4 únicos errores son 4 parejas que comparten email, y quedan marcados. Cuando dos fichas resultan ser la misma, no borro ninguna: la antigua apunta a la nueva." (Si te da tiempo, abre /contactos/350.)

## 2:10 – 2:50 · Una cifra de calidad y qué hacer (pantalla: /calidad)
"Solo 130 de 463 clientes, el 28 %, me han dado permiso para escribirles. La vinoteca tiene los datos de casi todos, pero no el permiso. Por eso lo primero que haría no es una campaña, sino pedir el consentimiento en la tienda física, que hoy no lo hace, y en las catas. Lo veis también en los segmentos: en los tres hay más gente fuera por falta de permiso que dentro."

## 2:50 – 3:00 · Cierre (pantalla: /segmentos)
"Los segmentos guardan la regla, no la lista: al abrirlos se recalculan, y el consentimiento no se puede quitar porque va dentro de la consulta."
