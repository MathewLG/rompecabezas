# Sistema visual del juego

**Borrador, sin dirección del dueño.** Estas decisiones las tomó quien programó, para poder jugar el hito 2. Se cambian cuando haya una dirección elegida.

Lectura: juego de mesa compartido, en el teléfono, sobrio. ENERGÍA 1, RITMO 1, MOVIMIENTO 1.

- **La imagen manda.** Las piezas traen todo el color. La mesa y los controles son neutros para no confundirse con ellas.
- **Mesa verde grisáceo (`#41524b`)**, como el tapete donde se arma un rompecabezas. Un solo tema, oscuro, para que las piezas resalten. La mesa es de tono medio para que se distingan piezas claras y oscuras.
- **Un solo acento, amarillo (`#f0b429`)**: avance, foco y pieza tomada. Lleva un borde oscuro para verse sobre cualquier pieza.
- **Atkinson Hyperlegible**, la misma letra de la Lotería. Licencia en `public/fuentes/`.
- **Los controles no tapan la mesa.** Van en barras aparte. En la primera versión flotaban encima y había piezas que no se podían tomar.
- **Lo que trae otra persona va con sombra**, sin nombre ni cursor. Si los cursores se ven o no, sigue sin decidirse.
- **Movimiento solo como respuesta:** la pieza se desliza a su lugar (160 ms) y brilla al unirse (450 ms). Lo que mueve otra persona llega en pocos pasos y se desliza en 400 ms. Con "reducir movimiento", no se desliza.
- **Botones de 44 px o más**, con foco visible.
- **La imagen de prueba** se dibuja con la semilla y tiene textura en todas partes, porque una zona lisa no se podría armar. No es la imagen final.

La pantalla de "completo" es provisional: qué se ve al terminar sigue sin decidirse.
