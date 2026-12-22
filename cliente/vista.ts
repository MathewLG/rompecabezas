// Qué parte de la mesa se ve. Pantalla = mesa × escala + (x, y).

export interface Tamano { ancho: number; alto: number }

/** Franja de la pantalla, en pixeles, donde arrastrar una pieza empuja la vista. */
const ORILLA = 44;
/** Lo más que avanza por cuadro. */
const EMPUJE = 9;

export class Vista {
  x = 0;
  y = 0;
  escala = 1;
  /** Si nadie ha movido la vista desde el último encuadre. */
  completa = false;
  pantalla: Tamano = { ancho: 1, alto: 1 };
  private readonly mesa: Tamano;
  /** Lo que mide una celda en la mesa: el acercamiento máximo la deja casi del tamaño de la pantalla. */
  private readonly celda: number;

  constructor(mesa: Tamano, celda: number) {
    this.mesa = mesa;
    this.celda = celda;
  }

  aMesa(px: number, py: number) {
    return { x: (px - this.x) / this.escala, y: (py - this.y) / this.escala };
  }

  aPantalla(x: number, y: number) {
    return { x: x * this.escala + this.x, y: y * this.escala + this.y };
  }

  mover(dx: number, dy: number) {
    if (dx || dy) this.completa = false;
    this.x += dx;
    this.y += dy;
    this.limitar();
  }

  /** Acerca o aleja sin que se mueva el punto (px, py) de la pantalla. */
  acercar(factor: number, px = this.pantalla.ancho / 2, py = this.pantalla.alto / 2) {
    const antes = this.escala;
    this.completa = false;
    const minima = this.escalaPara(this.mesa.ancho, this.mesa.alto) * 0.8;
    const maxima = (Math.min(this.pantalla.ancho, this.pantalla.alto) * 0.6) / this.celda;
    this.escala = Math.min(Math.max(antes * factor, minima), Math.max(minima, maxima));
    const real = this.escala / antes;
    this.x = px - (px - this.x) * real;
    this.y = py - (py - this.y) * real;
    this.limitar();
  }

  verTodo() {
    this.encuadrar(0, 0, this.mesa.ancho, this.mesa.alto);
  }

  encuadrar(x: number, y: number, ancho: number, alto: number) {
    this.completa = true;
    this.escala = this.escalaPara(ancho, alto);
    this.x = this.pantalla.ancho / 2 - (x + ancho / 2) * this.escala;
    this.y = this.pantalla.alto / 2 - (y + alto / 2) * this.escala;
  }

  /** Mueve lo necesario para que el punto de la mesa quede a la vista, lejos de la orilla. */
  mostrar(x: number, y: number) {
    const p = this.aPantalla(x, y);
    const falta = (v: number, largo: number) => {
      const margen = Math.min(80, largo / 4);
      return v < margen ? margen - v : v > largo - margen ? largo - margen - v : 0;
    };
    this.mover(falta(p.x, this.pantalla.ancho), falta(p.y, this.pantalla.alto));
  }

  enOrilla(px: number, py: number): boolean {
    return Math.min(px, py, this.pantalla.ancho - px, this.pantalla.alto - py) < ORILLA;
  }

  /** Avanza un cuadro hacia la orilla donde está el punto, mientras quede mesa de ese lado. */
  empujar(px: number, py: number): boolean {
    const avance = (v: number, origen: number, pantalla: number, mesa: number) => {
      const fin = origen + mesa * this.escala;
      if (v < ORILLA && origen < 0) return Math.min((ORILLA - v) * 0.2, EMPUJE, -origen);
      if (v > pantalla - ORILLA && fin > pantalla) return -Math.min((v - pantalla + ORILLA) * 0.2, EMPUJE, fin - pantalla);
      return 0;
    };
    const dx = avance(px, this.x, this.pantalla.ancho, this.mesa.ancho);
    const dy = avance(py, this.y, this.pantalla.alto, this.mesa.alto);
    if (!dx && !dy) return false;
    this.mover(dx, dy);
    return true;
  }

  private escalaPara(ancho: number, alto: number) {
    return Math.min(this.pantalla.ancho / ancho, this.pantalla.alto / alto) * 0.96;
  }

  /** La mesa nunca deja el centro de la pantalla: siempre hay algo a la vista. */
  private limitar() {
    const { ancho, alto } = this.pantalla;
    this.x = Math.min(Math.max(this.x, ancho / 2 - this.mesa.ancho * this.escala), ancho / 2);
    this.y = Math.min(Math.max(this.y, alto / 2 - this.mesa.alto * this.escala), alto / 2);
  }
}
