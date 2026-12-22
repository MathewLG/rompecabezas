// El tablero compartido: recibe mensajes, aplica las reglas en el orden en que llegan y avisa a todos.
// No sabe de Cloudflare: src/sala.ts lo conecta con las conexiones, el reloj y el almacenamiento.

import { leerDelJugador, type DelTablero, type GrupoPublico, type Miembro } from './protocolo.ts';
import type { Grupo, Tablero } from './tablero.ts';

/** Sin noticias de quien sostiene una pieza, se suelta. */
export const INACTIVO_MS = 30_000;
/** Ni moviéndola se puede sostener más que esto: nadie acapara una pieza. */
export const SOSTENER_MS = 120_000;
/** Cada cuánto se guardan las posiciones. Las uniones se guardan al momento. */
export const LOTE_MS = 5_000;
/** Mensajes seguidos que se aceptan, y cuántos se recuperan por segundo. */
const RAFAGA = 30;
const POR_SEGUNDO = 6;
/** Código con que se cierra la conexión de quien manda basura o demasiado. */
export const CIERRE_ABUSO = 1008;

export interface Conexion {
  /** Número de la conexión, mayor que 0 y sin repetir. */
  id: number;
  enviar(texto: string): void;
  cerrar(codigo: number, razon: string): void;
}

export interface Entorno {
  ahora(): number;
  /** Guarda el tablero completo. */
  guardar(): void;
}

interface Jugador {
  conexion: Conexion;
  fichas: number;
  fichasDesde: number;
  /** Desde cuándo sostiene algo y cuándo se supo de él por última vez. */
  tomo: number;
  ultima: number;
}

export class Motor {
  readonly tablero: Tablero;
  private readonly partida: string;
  private readonly entorno: Entorno;
  private readonly jugadores = new Map<number, Jugador>();
  /** Desde cuándo hay posiciones sin guardar. */
  private sinGuardar: number | null = null;

  constructor(partida: string, tablero: Tablero, entorno: Entorno) {
    this.partida = partida;
    this.tablero = tablero;
    this.entorno = entorno;
  }

  get personas(): number { return this.jugadores.size; }

  entrar(conexion: Conexion): void {
    this.reanudar(conexion);
    this.enviar(conexion, {
      t: 'estado', partida: this.partida, yo: conexion.id, personas: this.personas,
      mesa: this.tablero.partida.mesa, grupos: this.grupos(),
    });
    this.difundir({ t: 'personas', n: this.personas }, conexion.id);
  }

  /** Vuelve a registrar una conexión que siguió abierta mientras el objeto dormía. */
  reanudar(conexion: Conexion): void {
    const ahora = this.entorno.ahora();
    this.jugadores.set(conexion.id, { conexion, fichas: RAFAGA, fichasDesde: ahora, tomo: 0, ultima: 0 });
  }

  salir(id: number): void {
    if (!this.jugadores.delete(id)) return;
    this.regresar(id, false);
    this.difundir({ t: 'personas', n: this.personas });
  }

  recibir(id: number, texto: unknown): void {
    const j = this.jugadores.get(id);
    if (!j) return;
    if (!this.gastarFicha(j)) return this.expulsar(j, 'demasiados mensajes');
    const m = leerDelJugador(texto, this.tablero.partida.celdas.length);
    if (!m) return this.expulsar(j, 'mensaje no válido');

    const yo = String(id);
    const ahora = this.entorno.ahora();
    if (m.t === 'tomar') {
      const g = this.tablero.completo ? null : this.tablero.tomar(yo, m.p);
      if (!g) return this.enviar(j.conexion, { t: 'no' });
      j.tomo = j.ultima = ahora;
      this.difundir({ t: 'toma', g: g.id, d: id });
      return this.enviar(j.conexion, { t: 'si' });
    }

    const g = this.tablero.sostiene(yo);
    const esMia = g !== null && this.tablero.grupoDePieza(m.p) === g;
    if (m.t === 'mover') {
      // Puede llegar tarde, cuando el tablero ya se la quitó: no hay nada que contestar.
      if (!esMia) return;
      j.ultima = ahora;
      this.llevar(yo, g, m);
      const { x, y } = this.tablero.posicion(g.id);
      return this.difundir({ t: 'mueve', g: g.id, x, y });
    }
    if (!esMia) return this.enviar(j.conexion, { t: 'no' });
    if (m.t === 'cancelar') this.regresar(id, false);
    else {
      this.llevar(yo, g, m);
      this.soltar(id, g);
    }
    this.enviar(j.conexion, { t: 'si' });
  }

  /** Hace lo que ya venció: soltar piezas olvidadas y guardar el lote. */
  revisar(): void {
    const ahora = this.entorno.ahora();
    for (const [id, j] of this.jugadores) {
      if (this.tablero.sostiene(String(id)) && ahora >= this.vence(j)) this.regresar(id, true);
    }
    if (this.sinGuardar !== null && ahora >= this.sinGuardar + LOTE_MS) this.guardar();
  }

  /** En cuánto tiempo hay que llamar a `revisar`; null si no hay nada pendiente y el objeto puede dormir. */
  siguiente(): number | null {
    let cuando = this.sinGuardar === null ? Infinity : this.sinGuardar + LOTE_MS;
    for (const [id, j] of this.jugadores) {
      if (this.tablero.sostiene(String(id))) cuando = Math.min(cuando, this.vence(j));
    }
    return cuando === Infinity ? null : Math.max(0, cuando - this.entorno.ahora());
  }

  /** El tablero como lo ven los navegadores, del fondo al frente. */
  grupos(): GrupoPublico[] {
    return [...this.tablero.grupos.values()].map((g) => ({
      g: g.id, ...this.tablero.posicion(g.id), piezas: this.miembros(g, g.piezas), d: Number(g.dueno ?? 0),
    }));
  }

  private soltar(id: number, g: Grupo): void {
    const mias = [...g.piezas];
    const antes = new Map([...this.tablero.grupos.values()].map((o) => [o.id, o.piezas]));
    const { grupo, unidos } = this.tablero.soltar(String(id))!;
    const { x, y } = this.tablero.posicion(grupo);
    if (unidos.length === 0) {
      this.sinGuardar ??= this.entorno.ahora();
      return this.difundir({ t: 'suelta', g: grupo, x, y, d: id });
    }
    this.guardar();
    const ancla = this.tablero.grupos.get(grupo)!;
    const piezas = unidos.flatMap((o) => (o === g.id ? mias : antes.get(o)!));
    this.difundir({ t: 'une', g: grupo, x, y, d: id, otros: unidos, piezas: this.miembros(ancla, piezas) });
  }

  private regresar(id: number, caduco: boolean): void {
    const g = this.tablero.cancelar(String(id));
    if (!g) return;
    const { x, y } = this.tablero.posicion(g.id);
    this.difundir({ t: 'suelta', g: g.id, x, y, d: id, ...(caduco && { caduco }) });
  }

  private llevar(yo: string, g: Grupo, m: { p: number; x: number; y: number }): void {
    const p = this.tablero.posicion(m.p);
    this.tablero.mover(yo, g.dx + m.x - p.x, g.dy + m.y - p.y);
  }

  private miembros(g: Grupo, piezas: number[]): Miembro[] {
    const base = this.tablero.posicion(g.id);
    return piezas.map((p) => {
      const q = this.tablero.posicion(p);
      return [p, q.x - base.x, q.y - base.y];
    });
  }

  private guardar(): void {
    this.sinGuardar = null;
    this.entorno.guardar();
  }

  private vence(j: Jugador): number {
    return Math.min(j.ultima + INACTIVO_MS, j.tomo + SOSTENER_MS);
  }

  private gastarFicha(j: Jugador): boolean {
    const ahora = this.entorno.ahora();
    j.fichas = Math.min(RAFAGA, j.fichas + ((ahora - j.fichasDesde) / 1000) * POR_SEGUNDO);
    j.fichasDesde = ahora;
    if (j.fichas < 1) return false;
    j.fichas--;
    return true;
  }

  private expulsar(j: Jugador, razon: string): void {
    this.salir(j.conexion.id);
    j.conexion.cerrar(CIERRE_ABUSO, razon);
  }

  private enviar(conexion: Conexion, m: DelTablero): void {
    conexion.enviar(JSON.stringify(m));
  }

  private difundir(m: DelTablero, menos = 0): void {
    const texto = JSON.stringify(m);
    for (const [id, j] of this.jugadores) if (id !== menos) j.conexion.enviar(texto);
  }
}
