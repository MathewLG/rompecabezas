// Corta la imagen y acomoda los recortes en la lámina que recibe el navegador.

import { CAJA, LADO, PIXELES_CELDA, medidasDeLamina } from '../src/lamina.ts';
import { CELDA, MARGEN, generarPiezas, type Pieza } from '../src/piezas.ts';
import type { Partida } from '../src/tablero.ts';
import { pintarImagen } from './imagen.ts';

export function crearLamina(semilla: Uint8Array, partida: Partida): HTMLCanvasElement {
  const { columnas, filas, celdas } = partida;
  const imagen = lienzo(columnas * PIXELES_CELDA, filas * PIXELES_CELDA);
  pintarImagen(contexto(imagen), imagen.width, imagen.height, semilla);

  const medidas = medidasDeLamina(celdas.length);
  const lamina = lienzo(medidas.porFila * LADO, medidas.filas * LADO);
  const ctx = contexto(lamina);
  const formas = generarPiezas(semilla, columnas, filas);
  celdas.forEach((celda, id) => {
    ctx.save();
    ctx.translate((id % medidas.porFila) * LADO, Math.floor(id / medidas.porFila) * LADO);
    ctx.scale(LADO / CAJA, LADO / CAJA);
    recortar(ctx, formas[celda], imagen);
    ctx.restore();
  });
  return lamina;
}

function recortar(ctx: CanvasRenderingContext2D, p: Pieza, imagen: HTMLCanvasElement) {
  const [x0, y0] = [p.columna * CELDA - MARGEN, p.fila * CELDA - MARGEN];
  const contorno = new Path2D();
  contorno.moveTo(p.lados[0].inicio.x - x0, p.lados[0].inicio.y - y0);
  for (const c of p.lados.flatMap((l) => l.curvas)) {
    contorno.bezierCurveTo(c.c1.x - x0, c.c1.y - y0, c.c2.x - x0, c.c2.y - y0, c.fin.x - x0, c.fin.y - y0);
  }
  contorno.closePath();

  ctx.clip(contorno);
  const unidades = CELDA / PIXELES_CELDA;
  ctx.drawImage(imagen, -x0, -y0, imagen.width * unidades, imagen.height * unidades);
  // Canto: luz arriba a la izquierda y sombra abajo a la derecha, para distinguir piezas del mismo color.
  ctx.lineWidth = 26;
  for (const [color, d] of [['rgba(255,255,255,.4)', 9], ['rgba(0,0,0,.4)', -9]] as const) {
    ctx.save();
    ctx.translate(d, d);
    ctx.strokeStyle = color;
    ctx.stroke(contorno);
    ctx.restore();
  }
  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(20,24,22,.75)';
  ctx.stroke(contorno);
}

function lienzo(ancho: number, alto: number): HTMLCanvasElement {
  const l = document.createElement('canvas');
  l.width = ancho;
  l.height = alto;
  return l;
}

function contexto(l: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = l.getContext('2d');
  if (!ctx) throw new Error('El navegador no pudo crear un lienzo para las piezas');
  return ctx;
}
