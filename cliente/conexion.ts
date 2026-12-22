// La conexión con el tablero: se abre sola, se da cuenta si murió en silencio y vuelve a intentar.

import type { DelJugador, DelTablero } from '../src/protocolo.ts';

/** Sin respuesta en este tiempo, la conexión se da por muerta aunque el navegador no lo diga. */
const SIN_RESPUESTA_MS = 8_000;
/** Cada cuánto se pregunta si sigue ahí cuando nadie se mueve. */
const LATIDO_MS = 45_000;
const ESPERAS_MS = [500, 1_000, 2_000, 4_000, 8_000, 15_000, 30_000];

export class Conexion {
  /** Si ya llegó el estado del tablero por esta conexión. */
  lista = false;
  private ws: WebSocket | null = null;
  private intentos = 0;
  private reintento: ReturnType<typeof setTimeout> | undefined;
  private ultima = 0;
  /** Desde cuándo se espera algo: que abra, una respuesta o un latido. */
  private esperaDesde: number | null = null;
  private readonly alRecibir: (m: DelTablero) => void;
  private readonly alCortarse: () => void;

  constructor(alRecibir: (m: DelTablero) => void, alCortarse: () => void) {
    this.alRecibir = alRecibir;
    this.alCortarse = alCortarse;
    setInterval(() => this.vigilar(), 1_000);
    // Al volver a la pestaña o a tener red, no se espera al siguiente intento.
    addEventListener('online', () => this.abrir());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      if (this.ws) this.latir();
      else this.abrir();
    });
    this.abrir();
  }

  enviar(m: DelJugador): void {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify(m));
    if (m.t !== 'mover') this.esperaDesde ??= Date.now();
  }

  /** Cierra y vuelve a entrar para recibir el tablero completo. */
  reiniciar(): void {
    const ws = this.ws;
    if (!ws) return;
    // Cerrar una conexión muerta puede tardar: desde aquí ya no se le hace caso.
    ws.onmessage = ws.onclose = null;
    ws.close();
    this.cortada();
  }

  private abrir(): void {
    if (this.ws) return;
    clearTimeout(this.reintento);
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    this.ws = ws;
    this.esperaDesde = Date.now();
    ws.onclose = () => this.cortada();
    ws.onmessage = (e) => {
      this.ultima = Date.now();
      this.esperaDesde = null;
      if (e.data === 'pong') return;
      const m = JSON.parse(e.data) as DelTablero;
      if (m.t === 'estado') {
        this.lista = true;
        this.intentos = 0;
      }
      this.alRecibir(m);
    };
  }

  private cortada(): void {
    this.ws = null;
    this.lista = false;
    this.esperaDesde = null;
    const espera = ESPERAS_MS[Math.min(this.intentos++, ESPERAS_MS.length - 1)];
    // Con algo de azar, para que no regresen todos juntos si se cayó el servidor.
    this.reintento = setTimeout(() => this.abrir(), espera * (0.5 + Math.random()));
    this.alCortarse();
  }

  private vigilar(): void {
    if (this.esperaDesde !== null && Date.now() - this.esperaDesde > SIN_RESPUESTA_MS) this.reiniciar();
    else if (this.lista && !document.hidden && Date.now() - this.ultima > LATIDO_MS) this.latir();
  }

  private latir(): void {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    this.esperaDesde ??= Date.now();
    this.ws.send('ping');
  }
}
