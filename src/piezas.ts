// Contrato del generador de formas: qué entrega y en qué unidades.

export interface Punto { x: number; y: number }

/** Tramo de Bézier cúbica. Empieza donde terminó el anterior (o en `inicio` del lado). */
export interface Curva { c1: Punto; c2: Punto; fin: Punto }

/** Un lado de la pieza. Una recta también es una curva, con sus puntos de control sobre ella. */
export interface Lado { inicio: Punto; curvas: Curva[] }

export const ARRIBA = 0;
export const DERECHA = 1;
export const ABAJO = 2;
export const IZQUIERDA = 3;

export interface Pieza {
  columna: number;
  fila: number;
  /**
   * Arriba, derecha, abajo, izquierda: el contorno en el sentido del reloj, y cada lado
   * empieza en el punto donde termina el anterior.
   */
  lados: [Lado, Lado, Lado, Lado];
}

/** Lo que mide una celda. El tablero va de (0, 0) a (columnas × CELDA, filas × CELDA), con y hacia abajo. */
export const CELDA = 1000;

/** Largo de la semilla en bytes. */
export const LARGO_SEMILLA = 32;

export type Generador = (semilla: Uint8Array, columnas: number, filas: number) => Pieza[];

export class GeneradorPendiente extends Error {
  constructor() {
    super('generarPiezas todavía no está escrita (src/piezas.ts)');
    this.name = 'GeneradorPendiente';
  }
}

/** El mismo lado recorrido al revés: así lo ve la pieza vecina. */
export function invertir(lado: Lado): Lado {
  const puntos = [lado.inicio, ...lado.curvas.map((c) => c.fin)];
  return {
    inicio: puntos[puntos.length - 1],
    curvas: lado.curvas.map((c, i) => ({ c1: c.c2, c2: c.c1, fin: puntos[i] })).reverse(),
  };
}

/**
 * Forma de todas las piezas, por filas de arriba abajo y de izquierda a derecha.
 *
 * Las coordenadas son del tablero, no de la pieza: así el lado derecho de una pieza y el
 * izquierdo de su vecina son los mismos números y se pueden comparar sin tolerancia.
 *
 * La semilla y el resultado son secretos en el rompecabezas real: con ellos se arma solo.
 */
export const generarPiezas: Generador = (_semilla, _columnas, _filas) => {
  throw new GeneradorPendiente();
};
