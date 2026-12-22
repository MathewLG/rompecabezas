// Prepara una partida nueva: qué id le toca a cada pieza y dónde empieza en la mesa.

import { crearAzar, sha256 } from './azar.ts';
import { CELDA } from './piezas.ts';
import type { Partida } from './tablero.ts';

/** Separación entre piezas sueltas al empezar. */
const PASO = 1.5 * CELDA;
/** Lo más que una pieza se aparta del centro de su espacio. */
const DESORDEN = 0.12 * CELDA;

/**
 * Las piezas empiezan en dos franjas, a los lados de un hueco donde cabe el rompecabezas armado.
 * Los ids y los lugares se revuelven con una llave aparte, para que no digan nada de las formas.
 */
export function crearPartida(semilla: Uint8Array, columnas: number, filas: number, vertical: boolean): Partida {
  const llave = new Uint8Array(33);
  llave.set(semilla);
  llave[32] = 1;
  const azar = crearAzar(sha256(llave));
  const n = columnas * filas;
  const revolver = () => {
    const lista = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = azar.entero(i + 1);
      [lista[i], lista[j]] = [lista[j], lista[i]];
    }
    return lista;
  };

  const [aLoAncho, aLoAlto] = vertical ? [columnas, filas] : [filas, columnas];
  const hueco = Math.ceil((aLoAlto * CELDA) / PASO);
  const franja = Math.ceil(n / 2 / aLoAncho);
  const primera = Math.ceil(n / 2);
  const celdas = revolver();
  const lugares = revolver();
  const inicio = lugares.map((lugar) => {
    const enPrimera = lugar < primera;
    const k = enPrimera ? lugar : lugar - primera;
    const a = k % aLoAncho;
    const b = Math.floor(k / aLoAncho) + (enPrimera ? 0 : franja + hueco);
    const en = (i: number) => Math.round(i * PASO + (PASO - CELDA) / 2 + (azar.decimal() * 2 - 1) * DESORDEN);
    const [u, v] = [en(a), en(b)];
    return vertical ? { x: u, y: v } : { x: v, y: u };
  });
  const corto = aLoAncho * PASO;
  const largo = (franja * 2 + hueco) * PASO;
  return { columnas, filas, celdas, inicio, mesa: vertical ? { ancho: corto, alto: largo } : { ancho: largo, alto: corto } };
}
