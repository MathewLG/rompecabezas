// La partida en curso, en este navegador.

import type { Guardado } from '../src/tablero.ts';

const CLAVE = 'rompecabezas-solo';

export interface PartidaGuardada {
  version: 1;
  semilla: string;
  vertical: boolean;
  grupos?: Guardado;
}

export function leerPartida(): PartidaGuardada | null {
  try {
    const p = JSON.parse(localStorage.getItem(CLAVE) ?? 'null');
    return p?.version === 1 && typeof p.semilla === 'string' && /^[0-9a-f]{64}$/.test(p.semilla) ? p : null;
  } catch {
    return null;
  }
}

/** false si el navegador no deja guardar (modo privado o sin espacio). */
export function guardarPartida(p: PartidaGuardada): boolean {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}
