// Mensajes entre el navegador y el tablero compartido, en JSON.
// Las posiciones son la esquina de la celda de una pieza, en unidades de la mesa. Nunca se manda el
// corrimiento de un grupo ni el lugar de una pieza en la imagen: con eso se arma solo.

/** Una pieza y su distancia a la pieza que da nombre al grupo. Solo se conoce al estar unidas. */
export type Miembro = [pieza: number, x: number, y: number];

export interface GrupoPublico {
  /** Id de la pieza que da nombre al grupo. */
  g: number;
  x: number;
  y: number;
  piezas: Miembro[];
  /** Quién lo sostiene; 0 si nadie. */
  d: number;
}

/**
 * `p` es la pieza que se señaló y `x`, `y` dónde va esa pieza. Se manda la pieza y no el grupo
 * porque el grupo puede unirse a otro y cambiar de nombre mientras el mensaje viaja.
 */
export type DelJugador =
  | { t: 'tomar'; p: number }
  | { t: 'mover'; p: number; x: number; y: number }
  | { t: 'soltar'; p: number; x: number; y: number }
  | { t: 'cancelar'; p: number };

export type DelTablero =
  /** Lo primero que llega al conectarse. `yo` es el número de esta conexión. */
  | { t: 'estado'; partida: string; yo: number; personas: number; mesa: { ancho: number; alto: number }; grupos: GrupoPublico[] }
  | { t: 'toma'; g: number; d: number }
  | { t: 'mueve'; g: number; x: number; y: number }
  /** `caduco`: el tablero lo soltó porque pasó demasiado tiempo. */
  | { t: 'suelta'; g: number; x: number; y: number; d: number; caduco?: true }
  /** Los grupos `otros` pasan a ser parte de `g`; `piezas` son las que traían. */
  | { t: 'une'; g: number; x: number; y: number; d: number; otros: number[]; piezas: Miembro[] }
  | { t: 'personas'; n: number }
  /** Respuesta a cada tomar, soltar y cancelar, en orden y después del aviso a todos. */
  | { t: 'si' }
  | { t: 'no' };

const LARGO_MAXIMO = 120;

/** null si no es un mensaje que mande el juego. */
export function leerDelJugador(texto: unknown, piezas: number): DelJugador | null {
  if (typeof texto !== 'string' || texto.length > LARGO_MAXIMO) return null;
  let m: Partial<Record<string, unknown>> | null;
  try {
    m = JSON.parse(texto);
  } catch {
    return null;
  }
  if (typeof m !== 'object' || m === null) return null;
  const { t, p, x, y } = m;
  if (!Number.isInteger(p) || (p as number) < 0 || (p as number) >= piezas) return null;
  if (t === 'tomar' || t === 'cancelar') return { t, p: p as number };
  if ((t === 'mover' || t === 'soltar') && Number.isSafeInteger(x) && Number.isSafeInteger(y)) {
    return { t, p: p as number, x: x as number, y: y as number };
  }
  return null;
}
