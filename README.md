# El rompecabezas gigante

Un solo rompecabezas en la web que todos arman juntos en tiempo real. Nadie sabe cuál es la imagen: aparece conforme se unen las piezas. Cuando alguien coloca la última, queda terminado para todos.

Es un proyecto por gusto: sin dinero, premios, anuncios ni fecha de entrega.

## Estado

- [ ] **Hito 1, formas:** 100 piezas dibujadas a partir de una semilla y todas sus pruebas en verde
- [ ] Hito 2, una persona arma 100 piezas en el teléfono
- [ ] Hito 3, varias personas en el mismo tablero
- [ ] Hito 4, 10,000 piezas dentro del plan gratuito, con mediciones
- [ ] Hito 5, informe de qué se rompe primero camino a 1,000,000

Las decisiones y sus razones están en [docs/decisiones.md](docs/decisiones.md).

## Cómo correrlo

Requisitos: Node 22.18 o más nuevo.

```bash
npm install
npm test
npm run tipos
```

`npm run taller` abre el taller en http://localhost:8788: dibuja las piezas, marca las que rompen una regla y se actualiza al guardar el código. Es una herramienta local que no se publica, porque corre el generador en el navegador.

El generador de formas va en `generarPiezas`, en `src/piezas.ts`. Ahí mismo está el contrato que debe cumplir.
