// Convierte la imagen y las formas en recortes, uno por pieza, colocados según su id.
// Como los ids van revueltos, dos piezas vecinas no quedan juntas. A partir de aquí
// el juego solo usa los recortes: ni la imagen completa ni las formas.

import { CELDA, MARGEN, type Pieza } from '../src/piezas.ts';

/** Lado del recorte, en unidades de la mesa. */
const CAJA = CELDA + 2 * MARGEN;
/** Pixeles por celda: de cerca y de lejos. */
const GRANDE = 160;
const CHICO = 48;

interface Lamina { lienzo: HTMLCanvasElement; lado: number }

export class Recortes {
  private readonly porFila: number;
  private readonly grande: Lamina;
  private readonly chico: Lamina;
  private readonly sombra: Lamina;
  private readonly brillo: Lamina;
  private readonly alfa: Uint8ClampedArray;

  /** `piezas[i]` es la forma de la pieza con id `i`. */
  constructor(piezas: Pieza[], imagen: HTMLCanvasElement, pixelesPorUnidad: number) {
    this.porFila = Math.ceil(Math.sqrt(piezas.length));
    const filas = Math.ceil(piezas.length / this.porFila);
    this.grande = this.lamina(GRANDE, filas);
    const g = contexto(this.grande.lienzo);
    piezas.forEach((p, id) => this.recortar(g, p, id, imagen, pixelesPorUnidad));

    this.chico = this.lamina(CHICO, filas);
    const c = contexto(this.chico.lienzo, true);
    c.imageSmoothingQuality = 'high';
    c.drawImage(this.grande.lienzo, 0, 0, this.chico.lienzo.width, this.chico.lienzo.height);
    this.alfa = c.getImageData(0, 0, this.chico.lienzo.width, this.chico.lienzo.height).data;
    this.sombra = this.silueta('#0c1210');
    this.brillo = this.silueta('#ffffff');
  }

  /** Dibuja la pieza con la esquina de su celda en (x, y). `celda` es lo que mide en pantalla, en pixeles reales. */
  dibujar(ctx: CanvasRenderingContext2D, id: number, x: number, y: number, celda: number, cual: 'pieza' | 'sombra' | 'brillo' = 'pieza') {
    const lamina = cual === 'pieza' ? (celda > CHICO * 1.2 ? this.grande : this.chico) : this[cual];
    const escala = celda / CELDA;
    const { lado } = lamina;
    ctx.drawImage(lamina.lienzo, (id % this.porFila) * lado, Math.floor(id / this.porFila) * lado, lado, lado,
      x - MARGEN * escala, y - MARGEN * escala, CAJA * escala, CAJA * escala);
  }

  /** Si el punto, medido desde la esquina de la celda, cae en la pieza y no en el hueco de junto. */
  contiene(id: number, x: number, y: number): boolean {
    if (Math.min(x, y) < -MARGEN || Math.max(x, y) >= CELDA + MARGEN) return false;
    const { lado, lienzo } = this.chico;
    const px = (id % this.porFila) * lado + Math.floor(((x + MARGEN) / CAJA) * lado);
    const py = Math.floor(id / this.porFila) * lado + Math.floor(((y + MARGEN) / CAJA) * lado);
    return this.alfa[(py * lienzo.width + px) * 4 + 3] > 127;
  }

  private lamina(pixelesPorCelda: number, filas: number): Lamina {
    const lado = Math.ceil((CAJA / CELDA) * pixelesPorCelda);
    const lienzo = document.createElement('canvas');
    lienzo.width = lado * this.porFila;
    lienzo.height = lado * filas;
    return { lienzo, lado };
  }

  private silueta(color: string): Lamina {
    const lienzo = document.createElement('canvas');
    lienzo.width = this.chico.lienzo.width;
    lienzo.height = this.chico.lienzo.height;
    const ctx = contexto(lienzo);
    ctx.drawImage(this.chico.lienzo, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    return { lienzo, lado: this.chico.lado };
  }

  private recortar(ctx: CanvasRenderingContext2D, p: Pieza, id: number, imagen: HTMLCanvasElement, pixelesPorUnidad: number) {
    const { lado } = this.grande;
    const [x0, y0] = [p.columna * CELDA - MARGEN, p.fila * CELDA - MARGEN];
    const contorno = new Path2D();
    contorno.moveTo(p.lados[0].inicio.x - x0, p.lados[0].inicio.y - y0);
    for (const c of p.lados.flatMap((l) => l.curvas)) {
      contorno.bezierCurveTo(c.c1.x - x0, c.c1.y - y0, c.c2.x - x0, c.c2.y - y0, c.fin.x - x0, c.fin.y - y0);
    }
    contorno.closePath();

    ctx.save();
    ctx.translate((id % this.porFila) * lado, Math.floor(id / this.porFila) * lado);
    ctx.scale(lado / CAJA, lado / CAJA);
    ctx.clip(contorno);
    ctx.drawImage(imagen, -x0, -y0, imagen.width / pixelesPorUnidad, imagen.height / pixelesPorUnidad);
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
    ctx.restore();
  }
}

function contexto(lienzo: HTMLCanvasElement, lectura = false): CanvasRenderingContext2D {
  const ctx = lienzo.getContext('2d', { willReadFrequently: lectura });
  if (!ctx) throw new Error('El navegador no pudo crear un lienzo para las piezas');
  return ctx;
}
