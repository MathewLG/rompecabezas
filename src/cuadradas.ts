import { CELDA, type Generador, type Lado, type Punto } from './piezas.ts';

/** Recta de a hasta b como curva. */
export function recta(a: Punto, b: Punto): Lado {
  const en = (t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  return { inicio: a, curvas: [{ c1: en(0.25), c2: en(0.75), fin: b }] };
}

/** Piezas sin pestañas. Cumplen el contrato y sirven mientras no exista el generador de verdad. */
export const piezasCuadradas: Generador = (_semilla, columnas, filas) => {
  const punto = (c: number, f: number) => ({ x: c * CELDA, y: f * CELDA });
  return Array.from({ length: columnas * filas }, (_, i) => {
    const c = i % columnas;
    const f = Math.floor(i / columnas);
    const [a, b, d, e] = [punto(c, f), punto(c + 1, f), punto(c + 1, f + 1), punto(c, f + 1)];
    return { columna: c, fila: f, lados: [recta(a, b), recta(b, d), recta(d, e), recta(e, a)] };
  });
};
