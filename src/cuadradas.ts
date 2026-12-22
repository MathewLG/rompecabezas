import { CELDA, recta, type Generador } from './piezas.ts';

/** Piezas sin pestañas. Cumplen el contrato; sirven para comparar y para probar las reglas. */
export const piezasCuadradas: Generador = (_semilla, columnas, filas) => {
  const punto = (c: number, f: number) => ({ x: c * CELDA, y: f * CELDA });
  return Array.from({ length: columnas * filas }, (_, i) => {
    const c = i % columnas;
    const f = Math.floor(i / columnas);
    const [a, b, d, e] = [punto(c, f), punto(c + 1, f), punto(c + 1, f + 1), punto(c, f + 1)];
    return { columna: c, fila: f, lados: [recta(a, b), recta(b, d), recta(d, e), recta(e, a)] };
  });
};
