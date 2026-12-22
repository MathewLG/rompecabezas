// Cómo van los recortes en la lámina: una cuadrícula en orden de id. Los ids son al azar,
// así que dos piezas vecinas en la imagen no quedan juntas más que por casualidad.

import { CELDA, MARGEN } from './piezas.ts';

/** Lado de cada recorte, en unidades de la mesa. */
export const CAJA = CELDA + 2 * MARGEN;
/** Pixeles por celda en el archivo. */
export const PIXELES_CELDA = 160;
export const LADO = (CAJA / CELDA) * PIXELES_CELDA;

export function medidasDeLamina(piezas: number) {
  const porFila = Math.ceil(Math.sqrt(piezas));
  return { porFila, filas: Math.ceil(piezas / porFila) };
}
