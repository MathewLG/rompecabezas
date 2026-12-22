// Conecta el motor con un Durable Object. Cuando no hay nada en la mano de nadie ni nada por guardar,
// no queda ningún temporizador y el objeto puede dormir sin cerrar las conexiones.

import { DurableObject } from 'cloudflare:workers';
import { Motor, type Conexion } from './motor.ts';
import { abrirSecreto } from './secreto.ts';
import { Tablero, type Guardado } from './tablero.ts';

export interface Env {
  SALA: DurableObjectNamespace;
  /** Secreto con el tamaño y la semilla. Lo escribe `npm run crear`. */
  PARTIDA?: string;
  /** Conexiones que caben a la vez. */
  CUPO?: string;
}

const CUPO = 500;

export class Sala extends DurableObject<Env> {
  private motor!: Motor;
  private siguienteId = 1;
  private reloj: ReturnType<typeof setTimeout> | undefined;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      const { id, partida } = abrirSecreto(env.PARTIDA);
      // Con otro secreto empieza otro tablero, y el anterior se conserva.
      const clave = `tablero:${id}`;
      const tablero = new Tablero(partida, await ctx.storage.get<Guardado>(clave));
      this.motor = new Motor(id, tablero, {
        ahora: () => Date.now(),
        // Cloudflare retiene lo que se envíe después hasta que esto quede escrito:
        // nadie ve una unión que se pueda perder.
        guardar: () => { void ctx.storage.put(clave, tablero.exportar()); },
      });
      for (const ws of ctx.getWebSockets()) {
        const conexion = this.conexion(ws);
        this.siguienteId = Math.max(this.siguienteId, conexion.id + 1);
        this.motor.reanudar(conexion);
      }
    });
  }

  async fetch(_peticion: Request): Promise<Response> {
    if (this.motor.personas >= (Number(this.env.CUPO) || CUPO)) return new Response('El tablero está lleno', { status: 503 });
    const { 0: cliente, 1: servidor } = new WebSocketPair();
    this.ctx.acceptWebSocket(servidor);
    servidor.serializeAttachment(this.siguienteId++);
    this.motor.entrar(this.conexion(servidor));
    this.programar();
    return new Response(null, { status: 101, webSocket: cliente });
  }

  webSocketMessage(ws: WebSocket, mensaje: string | ArrayBuffer): void {
    this.motor.recibir(this.idDe(ws), mensaje);
    this.programar();
  }

  webSocketClose(ws: WebSocket): void {
    this.motor.salir(this.idDe(ws));
    this.programar();
  }

  webSocketError(ws: WebSocket): void {
    this.webSocketClose(ws);
  }

  private programar(): void {
    clearTimeout(this.reloj);
    const espera = this.motor.siguiente();
    if (espera === null) return;
    this.reloj = setTimeout(() => {
      this.motor.revisar();
      this.programar();
    }, espera);
  }

  private idDe(ws: WebSocket): number {
    return ws.deserializeAttachment() as number;
  }

  private conexion(ws: WebSocket): Conexion {
    return {
      id: this.idDe(ws),
      enviar(texto) {
        try { ws.send(texto); } catch { /* ya se cerró: webSocketClose la da de baja */ }
      },
      cerrar(codigo, razon) {
        try { ws.close(codigo, razon); } catch { /* ya se cerró */ }
      },
    };
  }
}
