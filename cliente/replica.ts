// La copia del tablero en este navegador. Tiene dos capas:
//   - lo que ha dicho el tablero compartido, aplicado en orden y sin adivinar nada;
//   - lo que esta persona acaba de hacer y todavía no tiene respuesta, que solo cambia lo que se dibuja.
// Cuando llega la respuesta, la segunda capa se quita. Por eso todas las copias terminan iguales.

import { CELDA } from '../src/piezas.ts';
import type { DelJugador, DelTablero, GrupoPublico } from '../src/protocolo.ts';

export type GrupoVisto = GrupoPublico;

interface Mano {
  /** Número de este agarre, para reconocer sus mensajes. */
  n: number;
  pieza: number;
  x: number;
  y: number;
  origen: { x: number; y: number };
  confirmada: boolean;
  desde: number;
  enviadas: number;
  movida: boolean;
}

interface Pendiente { n: number; t: 'tomar' | 'soltar' | 'cancelar'; pieza: number; x: number; y: number; nula?: true }

/** Lo que la pantalla debe contar de un mensaje recibido. */
export type Suceso =
  | { t: 'estado' }
  /** Las piezas que acaban de unirse, y si fue esta persona. */
  | { t: 'union'; piezas: number[]; mia: boolean }
  | { t: 'ganada' }
  | { t: 'caduco' };

/** Cuándo se manda la posición mientras se arrastra, desde que se tomó. Después, cada 10 segundos. */
const AVISOS_MS = [250, 900, 2500];
const AVISO_LARGO_MS = 10_000;

export class Replica {
  partida = '';
  yo = 0;
  personas = 0;
  mesa = { ancho: 1, alto: 1 };
  /** Del que lleva más tiempo sin tocarse al más reciente. */
  readonly grupos = new Map<number, GrupoVisto>();
  private grupoDe: number[] = [];
  private mano: Mano | null = null;
  private pendientes: Pendiente[] = [];
  private agarres = 0;
  private readonly enviar: (m: DelJugador) => void;
  private readonly ahora: () => number;

  constructor(enviar: (m: DelJugador) => void, ahora: () => number) {
    this.enviar = enviar;
    this.ahora = ahora;
  }

  get piezas(): number { return this.grupoDe.length; }
  get totalUniones(): number { return this.piezas - 1; }
  get uniones(): number { return this.piezas - this.grupos.size; }
  get completo(): boolean { return this.grupos.size === 1; }
  /** Si falta la respuesta de algo que se hizo. */
  get esperando(): boolean { return this.pendientes.length > 0; }
  get tomada(): number | null { return this.mano?.pieza ?? null; }

  grupoDePieza(pieza: number): GrupoVisto { return this.grupos.get(this.grupoDe[pieza])!; }

  /** El grupo que esta persona trae en la mano. */
  enMano(): GrupoVisto | null { return this.mano && this.grupoDePieza(this.mano.pieza); }

  /** Dónde se dibuja el grupo. */
  lugar(g: GrupoVisto): { x: number; y: number } {
    const propio = this.mano && this.grupoDe[this.mano.pieza] === g.g
      ? this.mano
      : this.pendientes.findLast((e) => e.t !== 'tomar' && !e.nula && this.grupoDe[e.pieza] === g.g);
    if (!propio) return { x: g.x, y: g.y };
    const [, ox, oy] = g.piezas.find(([p]) => p === propio.pieza)!;
    return this.acotar(g, propio.x - ox, propio.y - oy);
  }

  posicion(pieza: number): { x: number; y: number } {
    const g = this.grupoDePieza(pieza);
    const base = this.lugar(g);
    const [, ox, oy] = g.piezas.find(([p]) => p === pieza)!;
    return { x: base.x + ox, y: base.y + oy };
  }

  // ---- Lo que hace esta persona. Se ve al momento; el tablero confirma después. ----

  tomar(pieza: number): boolean {
    const g = this.grupoDePieza(pieza);
    if (this.mano || this.completo) return false;
    // Lo que se acaba de soltar aparece como propio hasta que llega la respuesta: se puede volver a tomar.
    if (g.d !== 0 && g.d !== this.yo) return false;
    const { x, y } = this.posicion(pieza);
    const n = ++this.agarres;
    this.mano = { n, pieza, x, y, origen: { x, y }, confirmada: false, desde: this.ahora(), enviadas: 0, movida: false };
    this.pedir({ n, t: 'tomar', pieza, x, y });
    return true;
  }

  llevar(x: number, y: number): void {
    if (!this.mano) return;
    this.mano.x = Math.round(x);
    this.mano.y = Math.round(y);
    this.mano.movida = true;
    this.avisar();
  }

  /** Manda la posición de lo que se arrastra, si ya toca. */
  avisar(): void {
    const m = this.mano;
    if (!m?.movida || this.ahora() < m.desde + this.aviso(m.enviadas)) return;
    m.movida = false;
    m.enviadas++;
    this.enviar({ t: 'mover', p: m.pieza, x: m.x, y: m.y });
  }

  soltar(): void {
    const m = this.mano;
    if (!m) return;
    this.mano = null;
    this.pedir({ n: m.n, t: 'soltar', pieza: m.pieza, x: m.x, y: m.y });
  }

  cancelar(): void {
    const m = this.mano;
    if (!m) return;
    this.mano = null;
    this.pedir({ n: m.n, t: 'cancelar', pieza: m.pieza, ...m.origen });
  }

  /** Se perdió la conexión: lo que no tuvo respuesta ya no cuenta. Al volver llega el estado completo. */
  desconectar(): void {
    this.mano = null;
    this.pendientes = [];
  }

  // ---- Lo que dice el tablero ----

  recibir(m: DelTablero): Suceso | null {
    switch (m.t) {
      case 'estado':
        this.desconectar();
        this.partida = m.partida;
        this.yo = m.yo;
        this.personas = m.personas;
        this.mesa = m.mesa;
        this.grupos.clear();
        this.grupoDe = [];
        for (const g of m.grupos) {
          this.grupos.set(g.g, g);
          for (const [p] of g.piezas) this.grupoDe[p] = g.g;
        }
        return { t: 'estado' };
      case 'personas':
        this.personas = m.n;
        return null;
      case 'toma': {
        const g = this.grupo(m.g);
        g.d = m.d;
        this.grupos.delete(g.g);
        this.grupos.set(g.g, g);
        return null;
      }
      case 'mueve':
        Object.assign(this.grupo(m.g), { x: m.x, y: m.y });
        return null;
      case 'suelta':
        Object.assign(this.grupo(m.g), { x: m.x, y: m.y, d: 0 });
        // Sin confirmar, la mano es de un agarre posterior al que caducó.
        if (!m.caduco || m.d !== this.yo || !this.mano?.confirmada) return null;
        this.mano = null;
        return { t: 'caduco' };
      case 'une': {
        const g = this.grupo(m.g);
        Object.assign(g, { x: m.x, y: m.y });
        for (const o of m.otros) this.grupos.delete(o);
        for (const [p] of m.piezas) this.grupoDe[p] = g.g;
        g.piezas.push(...m.piezas);
        return { t: 'union', piezas: m.piezas.map(([p]) => p), mia: m.d === this.yo };
      }
      case 'si': {
        const e = this.pendientes.shift();
        if (e?.t === 'tomar' && this.mano?.n === e.n) this.mano.confirmada = true;
        return null;
      }
      case 'no': {
        const e = this.pendientes.shift();
        if (e?.t !== 'tomar') return null;
        for (const o of this.pendientes) if (o.n === e.n) o.nula = true;
        if (this.mano?.n === e.n) this.mano = null;
        return { t: 'ganada' };
      }
    }
  }

  private pedir(e: Pendiente): void {
    this.pendientes.push(e);
    this.enviar(e.t === 'soltar' ? { t: e.t, p: e.pieza, x: e.x, y: e.y } : { t: e.t, p: e.pieza });
  }

  private aviso(enviadas: number): number {
    const ultimo = AVISOS_MS.length - 1;
    return enviadas <= ultimo ? AVISOS_MS[enviadas] : AVISOS_MS[ultimo] + (enviadas - ultimo) * AVISO_LARGO_MS;
  }

  private grupo(id: number): GrupoVisto {
    const g = this.grupos.get(id);
    if (!g) throw new Error(`El tablero habló de un grupo que aquí no existe: ${id}`);
    return g;
  }

  /** El mismo límite que pone el tablero: lo que se arrastra se asoma a lo más una celda. */
  private acotar(g: GrupoVisto, x: number, y: number): { x: number; y: number } {
    let [x0, y0, x1, y1] = [0, 0, 0, 0];
    for (const [, ox, oy] of g.piezas) {
      x0 = Math.min(x0, ox); y0 = Math.min(y0, oy);
      x1 = Math.max(x1, ox); y1 = Math.max(y1, oy);
    }
    return {
      x: Math.min(Math.max(x, -CELDA - x0), this.mesa.ancho - x1),
      y: Math.min(Math.max(y, -CELDA - y0), this.mesa.alto - y1),
    };
  }
}
