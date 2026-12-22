// Reglas del tablero: quién sostiene qué, dónde está cada grupo y qué se une al soltar.
// No sabe de pantallas ni de red. Procesa una acción a la vez, y el orden en que llegan decide.

import { CELDA } from './piezas.ts';

/** Qué tan cerca de su lugar, en cada eje, hay que soltar una pieza para que se una. */
export const TOLERANCIA = 0.3 * CELDA;

export interface Partida {
  columnas: number;
  filas: number;
  /** Lugar de cada pieza en la imagen (fila × columnas + columna), según su id. Es la solución: no sale del servidor. */
  celdas: number[];
  /** Tamaño de la mesa, en las mismas unidades que las piezas. */
  mesa: { ancho: number; alto: number };
  /** Dónde empieza cada pieza: la esquina de arriba a la izquierda de su celda. */
  inicio: { x: number; y: number }[];
}

export interface Grupo {
  id: number;
  /**
   * Cuánto está corrido el grupo respecto a la imagen armada. Dos grupos encajan justo
   * cuando su corrimiento es igual. También revela la solución.
   */
  dx: number;
  dy: number;
  piezas: number[];
  /** Quién lo sostiene. */
  dueno: string | null;
}

/** Lo que se guarda de una partida: cada grupo con su corrimiento y sus piezas, del fondo al frente. */
export type Guardado = [dx: number, dy: number, piezas: number[]][];

export interface Soltado {
  grupo: number;
  /** Grupos que se unieron y dejaron de existir. Vacío si no hubo unión. */
  unidos: number[];
}

interface Agarre { grupo: number; dx: number; dy: number }

export class Tablero {
  readonly partida: Partida;
  /** En orden: el último se tomó más recientemente. */
  readonly grupos = new Map<number, Grupo>();
  private readonly grupoDe: number[];
  private readonly piezaEn: number[];
  private readonly agarres = new Map<string, Agarre>();

  constructor(partida: Partida, guardado?: Guardado) {
    this.partida = partida;
    const n = partida.columnas * partida.filas;
    this.piezaEn = new Array(n).fill(-1);
    partida.celdas.forEach((celda, id) => { this.piezaEn[celda] = id; });
    if (partida.celdas.length !== n || partida.inicio.length !== n || this.piezaEn.includes(-1)) {
      throw new Error('La partida no tiene una pieza en cada lugar');
    }
    this.grupoDe = new Array(n).fill(-1);
    const inicial: Guardado = guardado ?? partida.inicio.map((p, id) => {
      const celda = this.celda(id);
      return [p.x - celda.x, p.y - celda.y, [id]];
    });
    for (const [dx, dy, piezas] of inicial) {
      if (!Number.isInteger(dx) || !Number.isInteger(dy)) throw new Error('Un grupo no tiene posición entera');
      if (piezas.length === 0) throw new Error('Hay un grupo sin piezas');
      const id = piezas[0];
      for (const p of piezas) {
        if (this.grupoDe[p] !== -1) throw new Error(`La pieza ${p} no existe o está repetida`);
        this.grupoDe[p] = id;
      }
      this.grupos.set(id, { id, dx, dy, piezas: [...piezas], dueno: null });
    }
    if (this.grupoDe.includes(-1)) throw new Error('Faltan piezas en la partida guardada');
  }

  /** Uniones hechas. El rompecabezas termina al llegar a `totalUniones`. */
  get uniones(): number { return this.totalUniones - (this.grupos.size - 1); }
  get totalUniones(): number { return this.grupoDe.length - 1; }
  get completo(): boolean { return this.grupos.size === 1; }

  grupoDePieza(pieza: number): Grupo | undefined {
    return this.grupos.get(this.grupoDe[pieza]);
  }

  posicion(pieza: number): { x: number; y: number } {
    const g = this.grupoDePieza(pieza)!;
    const celda = this.celda(pieza);
    return { x: celda.x + g.dx, y: celda.y + g.dy };
  }

  /** El primero que lo pide se lo queda. Cada persona sostiene un grupo a la vez. */
  tomar(jugador: string, pieza: number): Grupo | null {
    const g = this.grupoDePieza(pieza);
    if (!g || g.dueno !== null || this.agarres.has(jugador)) return null;
    g.dueno = jugador;
    this.agarres.set(jugador, { grupo: g.id, dx: g.dx, dy: g.dy });
    this.grupos.delete(g.id);
    this.grupos.set(g.id, g);
    return g;
  }

  sostiene(jugador: string): Grupo | null {
    const agarre = this.agarres.get(jugador);
    return agarre ? this.grupos.get(agarre.grupo)! : null;
  }

  /** Lleva lo que sostiene a un corrimiento. Puede asomarse una celda fuera de la mesa, para unirse a algo de la orilla. */
  mover(jugador: string, dx: number, dy: number): boolean {
    const g = this.sostiene(jugador);
    if (!g || !Number.isFinite(dx) || !Number.isFinite(dy)) return false;
    this.colocar(g, Math.round(dx), Math.round(dy), CELDA);
    return true;
  }

  /**
   * Suelta y une con lo que esté cerca, si nadie lo sostiene. Se mueve lo soltado, no lo que ya
   * estaba en la mesa. Si toca varios grupos, manda el más grande y los otros se acomodan a él.
   */
  soltar(jugador: string): Soltado | null {
    const g = this.sostiene(jugador);
    if (!g) return null;
    this.agarres.delete(jugador);
    g.dueno = null;

    const cercanos = this.vecinosDe(g).filter((o) =>
      o.dueno === null && Math.abs(o.dx - g.dx) <= TOLERANCIA && Math.abs(o.dy - g.dy) <= TOLERANCIA);
    if (cercanos.length === 0) {
      this.colocar(g, g.dx, g.dy, 0);
      return { grupo: g.id, unidos: [] };
    }
    cercanos.sort((a, b) => b.piezas.length - a.piezas.length || a.id - b.id);
    const ancla = cercanos[0];
    const unidos = [g, ...cercanos.slice(1)];
    for (const o of unidos) {
      for (const p of o.piezas) this.grupoDe[p] = ancla.id;
      ancla.piezas.push(...o.piezas);
      this.grupos.delete(o.id);
    }
    this.colocar(ancla, ancla.dx, ancla.dy, 0);
    return { grupo: ancla.id, unidos: unidos.map((o) => o.id) };
  }

  /** Lo regresa a donde estaba al tomarlo, sin unir nada. */
  cancelar(jugador: string): Grupo | null {
    const g = this.sostiene(jugador);
    if (!g) return null;
    const agarre = this.agarres.get(jugador)!;
    this.agarres.delete(jugador);
    g.dueno = null;
    g.dx = agarre.dx;
    g.dy = agarre.dy;
    return g;
  }

  /** Lo que alguien sostiene se guarda en el lugar de donde lo tomó. */
  exportar(): Guardado {
    return [...this.grupos.values()].map((g) => {
      const { dx, dy } = (g.dueno !== null && this.agarres.get(g.dueno)) || g;
      return [dx, dy, [...g.piezas]];
    });
  }

  private celda(pieza: number): { x: number; y: number } {
    const c = this.partida.celdas[pieza];
    return { x: (c % this.partida.columnas) * CELDA, y: Math.floor(c / this.partida.columnas) * CELDA };
  }

  private vecinosDe(g: Grupo): Grupo[] {
    const { columnas, filas, celdas } = this.partida;
    const vistos = new Set<number>();
    for (const p of g.piezas) {
      const c = celdas[p] % columnas;
      const f = Math.floor(celdas[p] / columnas);
      if (c > 0) vistos.add(this.grupoDe[this.piezaEn[celdas[p] - 1]]);
      if (c + 1 < columnas) vistos.add(this.grupoDe[this.piezaEn[celdas[p] + 1]]);
      if (f > 0) vistos.add(this.grupoDe[this.piezaEn[celdas[p] - columnas]]);
      if (f + 1 < filas) vistos.add(this.grupoDe[this.piezaEn[celdas[p] + columnas]]);
    }
    vistos.delete(g.id);
    return [...vistos].map((id) => this.grupos.get(id)!);
  }

  /** Pone el grupo en su corrimiento sin dejar que salga de la mesa más que el margen. */
  private colocar(g: Grupo, dx: number, dy: number, margen: number): void {
    const { ancho, alto } = this.partida.mesa;
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of g.piezas) {
      const c = this.celda(p);
      x0 = Math.min(x0, c.x); y0 = Math.min(y0, c.y);
      x1 = Math.max(x1, c.x + CELDA); y1 = Math.max(y1, c.y + CELDA);
    }
    g.dx = Math.min(Math.max(dx, -margen - x0), ancho + margen - x1);
    g.dy = Math.min(Math.max(dy, -margen - y0), alto + margen - y1);
  }
}
