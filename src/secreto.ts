// Lo único secreto de una partida: su tamaño y su semilla, como "10x10:<64 dígitos hexadecimales>".
// De ahí salen las formas, los ids y la solución. Vive en el secreto PARTIDA del servidor.

import { sha256 } from './azar.ts';
import { crearPartida } from './partida.ts';
import type { Partida } from './tablero.ts';

export interface PartidaSecreta {
  semilla: Uint8Array;
  /** Nombre público de la partida. No sirve para llegar a la semilla. */
  id: string;
  partida: Partida;
}

const FORMATO = /^([1-9]\d{0,2})x([1-9]\d{0,2}):([0-9a-f]{64})$/;

export function escribirSecreto(columnas: number, filas: number, semilla: Uint8Array): string {
  return `${columnas}x${filas}:${aHex(semilla)}`;
}

export function abrirSecreto(texto: string | undefined): PartidaSecreta {
  const partes = FORMATO.exec(texto ?? '');
  // El mensaje no repite lo que llegó: podría ser un secreto mal copiado.
  if (!partes) throw new Error('El secreto PARTIDA falta o no tiene la forma "10x10:<64 dígitos hexadecimales>"');
  const semilla = Uint8Array.from(partes[3].match(/../g)!, (n) => parseInt(n, 16));
  const llave = new Uint8Array(33);
  llave.set(semilla);
  llave[32] = 2;
  return {
    semilla,
    id: aHex(sha256(llave)).slice(0, 16),
    // La mesa es la misma para todos, así que va vertical: primero el teléfono.
    partida: crearPartida(semilla, Number(partes[1]), Number(partes[2]), true),
  };
}

const aHex = (b: Uint8Array) => Array.from(b, (n) => n.toString(16).padStart(2, '0')).join('');
