// Formas de las piezas: el contrato, en qué unidades va y el generador.

import { crearAzar, type Azar } from './azar.ts';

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

/** Lo más que puede salirse una pieza de su celda, por cualquier lado. De aquí sale el tamaño de su recorte. */
export const MARGEN = 350;

export type Generador = (semilla: Uint8Array, columnas: number, filas: number) => Pieza[];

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
export const generarPiezas: Generador = (semilla, columnas, filas) => {
  // Cada esquina y cada borde usa su propio flujo de azar: su forma no depende de lo que se generó antes.
  const ancho = columnas + 1;
  const flujo = (tipo: number, columna: number, fila: number) => (fila * ancho + columna) * 3 + tipo;

  const esquinas = Array.from({ length: ancho * (filas + 1) }, (_, i): Punto => {
    const c = i % ancho;
    const f = Math.floor(i / ancho);
    const azar = crearAzar(semilla, flujo(0, c, f));
    const [dx, dy] = [entre(azar, -CORRIMIENTO, CORRIMIENTO), entre(azar, -CORRIMIENTO, CORRIMIENTO)];
    return {
      x: c * CELDA + (c === 0 || c === columnas ? 0 : Math.round(dx)),
      y: f * CELDA + (f === 0 || f === filas ? 0 : Math.round(dy)),
    };
  });
  const esquina = (c: number, f: number) => esquinas[f * ancho + c];

  const horizontales = Array.from({ length: columnas * (filas + 1) }, (_, i) => {
    const c = i % columnas;
    const f = Math.floor(i / columnas);
    const [a, b] = [esquina(c, f), esquina(c + 1, f)];
    return f === 0 || f === filas ? recta(a, b) : conPestana(a, b, crearAzar(semilla, flujo(1, c, f)));
  });
  const verticales = Array.from({ length: ancho * filas }, (_, i) => {
    const c = i % ancho;
    const f = Math.floor(i / ancho);
    const [a, b] = [esquina(c, f), esquina(c, f + 1)];
    return c === 0 || c === columnas ? recta(a, b) : conPestana(a, b, crearAzar(semilla, flujo(2, c, f)));
  });

  return Array.from({ length: columnas * filas }, (_, i) => {
    const c = i % columnas;
    const f = Math.floor(i / columnas);
    return {
      columna: c,
      fila: f,
      lados: [
        horizontales[f * columnas + c],
        verticales[f * ancho + c + 1],
        invertir(horizontales[(f + 1) * columnas + c]),
        invertir(verticales[f * ancho + c]),
      ],
    };
  });
};

/** Lo más que se corre una esquina interior en cada eje. */
const CORRIMIENTO = 55;

const entre = (azar: Azar, minimo: number, maximo: number) => minimo + (maximo - minimo) * azar.decimal();

/** Recta de a hasta b como curva. */
export function recta(a: Punto, b: Punto): Lado {
  const en = (t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  return { inicio: a, curvas: [{ c1: en(0.25), c2: en(0.75), fin: b }] };
}

/**
 * Borde con una pestaña hacia cualquiera de los dos lados. Se describe como si fuera de (0, 0)
 * a (1, 0) y se lleva a su lugar: hombro, cuello, cabeza (dos curvas), cuello y hombro.
 */
function conPestana(a: Punto, b: Punto, azar: Azar): Lado {
  const sentido = azar.entero(2) === 0 ? 1 : -1;
  const centro = entre(azar, 0.42, 0.58);
  const alto = entre(azar, 0.2, 0.26);
  const cuello = entre(azar, 0.04, 0.065);
  const cabeza = cuello + entre(azar, 0.045, 0.07);
  const ladeo = entre(azar, -0.025, 0.025);
  const [ondaA, ondaB] = [entre(azar, -0.05, 0.05), entre(azar, -0.05, 0.05)];
  const garganta = alto * 0.3;
  const medio = alto * 0.64;

  // Redondear deja coordenadas enteras, que se guardan y comparan sin error.
  const en = (t: number, d: number): Punto => ({
    x: Math.round(a.x + (b.x - a.x) * t - (b.y - a.y) * d * sentido),
    y: Math.round(a.y + (b.y - a.y) * t + (b.x - a.x) * d * sentido),
  });
  const x = centro + ladeo;
  return {
    inicio: a,
    curvas: [
      { c1: en(0.18, ondaA), c2: en(centro - cuello + 0.015, -0.035), fin: en(centro - cuello, garganta) },
      { c1: en(centro - cuello - 0.01, garganta + 0.03), c2: en(x - cabeza, medio - 0.06), fin: en(x - cabeza, medio) },
      { c1: en(x - cabeza, medio + 0.055), c2: en(x - cabeza * 0.55, alto), fin: en(x, alto) },
      { c1: en(x + cabeza * 0.55, alto), c2: en(x + cabeza, medio + 0.055), fin: en(x + cabeza, medio) },
      { c1: en(x + cabeza, medio - 0.06), c2: en(centro + cuello + 0.01, garganta + 0.03), fin: en(centro + cuello, garganta) },
      { c1: en(centro + cuello - 0.015, -0.035), c2: en(0.82, ondaB), fin: b },
    ],
  };
}
