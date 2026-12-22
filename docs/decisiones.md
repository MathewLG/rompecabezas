# Decisiones

Cada una dice qué opciones había, cuál se eligió y por qué. Las cifras sin la palabra "medido" son cálculos.

## 1. La semilla son 32 bytes al azar (22 de diciembre de 2026)

- **Opciones:** un número, como 12345, o 32 bytes.
- **Elección:** 32 bytes, con ChaCha20 como generador (el mismo de la Lotería).
- **Razón:** el repositorio es público, así que cualquiera puede correr el generador. Con una semilla corta, un programa prueba todas hasta que las formas coinciden con las que ve y arma todo el rompecabezas. En el taller, una semilla de texto se convierte a 32 bytes con SHA-256; esas son solo de prueba.

## 2. Un solo Durable Object decide todo el tablero (22 de diciembre de 2026)

- **Opciones:** un objeto para todo, o uno por región con un protocolo para los grupos que cruzan bordes.
- **Elección:** uno solo.
- **Razón:** es más simple y la cuota lo favorece. El plan gratuito da 13,000 GB-s al día, y un objeto despierto las 24 horas gasta 86,400 s × 0.128 GB = 11,059. Dos despiertos todo el día no caben. Se revisa si las mediciones del hito 4 muestran que un objeto no alcanza.

## 3. Cinco mensajes por movimiento (22 de diciembre de 2026)

- **Opciones:** solo tomar y soltar (2 mensajes), o agregar hasta 3 posiciones intermedias (5 mensajes).
- **Elección:** 5, y bajar a 2 cuando la cuota del día pase de un umbral.
- **Razón:** con 6 movimientos por minuto (supuesto, sin medir) son 30 mensajes por jugador por minuto. Si 20 mensajes cuentan como una solicitud y se reserva el 10%, caben unas 1,000 horas de jugador al día, o 250 personas durante 4 horas. Si esa proporción no aplica al tope gratuito, caben 12. **Falta comprobarlo** antes de abrirlo al público. Bajar a 2 tampoco está hecho: va con las mediciones del hito 4.

## 4. Las posiciones sueltas se guardan por lotes; las uniones, al momento (22 de diciembre de 2026)

- **Opciones:** una fila por cada pieza soltada, o una fila por lote cada 5 segundos.
- **Elección:** lotes para las posiciones y escritura inmediata para las uniones.
- **Razón:** el tope es de 100,000 filas escritas al día, y 1,000 horas de jugador son 360,000 piezas soltadas. Por lotes son 17,280 filas como máximo. Un reinicio puede perder 5 segundos de piezas movidas, pero nunca una unión.

## 5. El navegador recibe imágenes ya recortadas, no contornos (22 de diciembre de 2026)

- **Opciones:** mandar los contornos como curvas, o cada pieza como imagen recortada, revuelta entre varios archivos.
- **Elección:** imágenes.
- **Razón:** los bordes vecinos son idénticos, y con las curvas un programa encuentra cada pareja con una búsqueda exacta. El servidor se queda con la semilla, la fila y columna de cada pieza, la imagen completa y la relación entre ids y lugares.
- **Lo que no se puede evitar:** que un programa compare bordes y colores en las imágenes. Los límites de velocidad solo lo hacen más lento en el tablero compartido.

## 6. Al soltar, se mueve lo soltado y manda el grupo más grande (22 de diciembre de 2026)

- **Opciones:** acomodar todo a la pieza soltada, o acomodar la pieza a lo que ya estaba en la mesa.
- **Elección:** lo que está en la mesa no se mueve. Si la pieza toca varios grupos, el más grande se queda quieto y los demás se acomodan a él.
- **Razón:** lo que otra persona está mirando no salta de lugar. Solo se une con grupos que nadie sostiene: si dos personas sueltan a la vez piezas que encajan, la primera no une nada y la segunda se une a la primera.
- **Tolerancia:** 30% de una celda en cada eje. Es un valor inicial, se ajusta jugando.

## 7. La mesa tiene orillas y las piezas dejan un hueco al centro (22 de diciembre de 2026)

- **Opciones:** mesa sin fin, o mesa con tamaño fijo.
- **Elección:** tamaño fijo, con las piezas en dos franjas y lugar para el rompecabezas armado en medio.
- **Razón:** nadie puede perder ni esconder una pieza lejos, y "Ver todo" siempre muestra todo.

## 8. El tablero decide y el navegador solo se adelanta en lo que dibuja (22 de diciembre de 2026)

- **Opciones:** que cada navegador calcule las uniones y se corrijan las diferencias, o que solo decida el servidor.
- **Elección:** decide el servidor, en el orden en que llegan los mensajes. El navegador guarda aparte lo que el tablero ya confirmó y lo que la persona acaba de hacer. Lo segundo solo cambia el dibujo y se quita al llegar la respuesta.
- **Razón:** mover una pieza se siente inmediato y aun así todas las copias terminan iguales. Si otra persona ganó la pieza, regresa deslizándose y un mensaje lo dice.
- **Detalle:** los mensajes nombran la pieza, no el grupo, porque el grupo puede unirse a otro mientras el mensaje viaja.

## 9. Una pieza se suelta a los 30 segundos sin moverla y a los 2 minutos en total (22 de diciembre de 2026)

- **Opciones:** dejarla donde iba, o regresarla a donde estaba.
- **Elección:** regresarla, igual que al desconectarse. Nunca se une por caducar.
- **Razón:** nadie eligió ese lugar. El máximo de 2 minutos evita que alguien acapare una pieza moviéndola sin parar. Los dos tiempos son valores iniciales.
- **Contra el abuso:** una pieza por conexión, orillas en la mesa y a lo más 6 mensajes por segundo con ráfagas de 30. Quien se pasa se desconecta. Alguien que abra muchas conexiones puede sostener muchas piezas; falta un límite para eso.

## 10. El tablero se guarda entero en un solo registro (22 de diciembre de 2026)

- **Opciones:** un registro por grupo, o todo el tablero en uno.
- **Elección:** uno solo, con los tiempos de la decisión 4.
- **Razón:** el plan cobra por registro escrito, no por tamaño. Con 10,000 piezas serían unos 200 KB (calculado), lejos del máximo de 2 MB por valor. Se revisa en el hito 4.

## 11. Las piezas se recortan antes, en la máquina de quien crea la partida (22 de diciembre de 2026)

- **Opciones:** recortar en el servidor, o antes de publicar con una herramienta local.
- **Elección:** `npm run crear`, que recorta en el navegador de esta máquina y deja una lámina en `public/generado/piezas/`.
- **Razón:** un Worker no sabe dibujar y hacerlo ahí pediría una dependencia grande. La lámina se sirve como archivo estático, que no gasta cuota.
- **El secreto es uno solo:** `PARTIDA`, con el tamaño y la semilla. De ahí el servidor recalcula ids, lugares y solución. La lámina y su nombre no llevan nada de eso.
- **Límite:** 14 × 14 piezas por lámina. Más grande no cabe en un lienzo de iPhone (unos 16 millones de pixeles, dato de memoria, sin comprobar). Se parte en varias en el hito 4.

## Fuentes

Consultadas el 22 de diciembre de 2026 en el repositorio `cloudflare/cloudflare-docs` (commit `1a7ac43`), de donde sale la documentación oficial:

- [Precios de Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/): solicitudes, GB-s, filas y proporción 20:1
- [Límites de Durable Objects](https://developers.cloudflare.com/durable-objects/platform/limits/)
- [Límites de Workers](https://developers.cloudflare.com/workers/platform/limits/)
