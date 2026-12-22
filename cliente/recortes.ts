// Las piezas listas para dibujarse, a partir de la lámina. El juego no conoce ni la imagen ni las formas.

import { CAJA, LADO, PIXELES_CELDA, medidasDeLamina } from '../src/lamina.ts';
import { CELDA, MARGEN } from '../src/piezas.ts';

/** Pixeles por celda en la copia para verlas de lejos. */
const PIXELES_CHICA = 48;
const LADO_CHICO = Math.ceil((CAJA / CELDA) * PIXELES_CHICA);

export class Recortes {
  private readonly porFila: number;
  private readonly grande: CanvasImageSource;
  private readonly chico: HTMLCanvasElement;
  private readonly sombra: HTMLCanvasElement;
  private readonly brillo: HTMLCanvasElement;
  private readonly alfa: Uint8ClampedArray;

  constructor(lamina: HTMLCanvasElement | HTMLImageElement, piezas: number) {
    const medidas = medidasDeLamina(piezas);
    if (lamina.width !== medidas.porFila * LADO || lamina.height !== medidas.filas * LADO) {
      throw new Error('La lámina de piezas no es de esta partida');
    }
    this.porFila = medidas.porFila;
    this.grande = lamina;
    this.chico = document.createElement('canvas');
    this.chico.width = medidas.porFila * LADO_CHICO;
    this.chico.height = medidas.filas * LADO_CHICO;
    const ctx = contexto(this.chico, true);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(lamina, 0, 0, this.chico.width, this.chico.height);
    this.alfa = ctx.getImageData(0, 0, this.chico.width, this.chico.height).data;
    this.sombra = this.silueta('#0c1210');
    this.brillo = this.silueta('#ffffff');
  }

  /** Dibuja la pieza con la esquina de su celda en (x, y). `celda` es lo que mide en pantalla, en pixeles reales. */
  dibujar(ctx: CanvasRenderingContext2D, id: number, x: number, y: number, celda: number, cual: 'pieza' | 'sombra' | 'brillo' = 'pieza') {
    const deCerca = cual === 'pieza' && celda > PIXELES_CHICA * 1.2;
    const fuente = deCerca ? this.grande : cual === 'pieza' ? this.chico : this[cual];
    const lado = deCerca ? LADO : LADO_CHICO;
    const escala = celda / CELDA;
    ctx.drawImage(fuente, (id % this.porFila) * lado, Math.floor(id / this.porFila) * lado, lado, lado,
      x - MARGEN * escala, y - MARGEN * escala, CAJA * escala, CAJA * escala);
  }

  /** Si el punto, medido desde la esquina de la celda, cae en la pieza y no en el hueco de junto. */
  contiene(id: number, x: number, y: number): boolean {
    if (Math.min(x, y) < -MARGEN || Math.max(x, y) >= CELDA + MARGEN) return false;
    const px = (id % this.porFila) * LADO_CHICO + Math.floor(((x + MARGEN) / CAJA) * LADO_CHICO);
    const py = Math.floor(id / this.porFila) * LADO_CHICO + Math.floor(((y + MARGEN) / CAJA) * LADO_CHICO);
    return this.alfa[(py * this.chico.width + px) * 4 + 3] > 127;
  }

  private silueta(color: string): HTMLCanvasElement {
    const lienzo = document.createElement('canvas');
    lienzo.width = this.chico.width;
    lienzo.height = this.chico.height;
    const ctx = contexto(lienzo);
    ctx.drawImage(this.chico, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    return lienzo;
  }
}

function contexto(lienzo: HTMLCanvasElement, lectura = false): CanvasRenderingContext2D {
  const ctx = lienzo.getContext('2d', { willReadFrequently: lectura });
  if (!ctx) throw new Error('El navegador no pudo crear un lienzo para las piezas');
  return ctx;
}
