// Lo poco que usamos de los tipos de Cloudflare, para revisar tipos sin sumar una dependencia.
// Si se agrega wrangler al proyecto, este archivo se reemplaza por los que genera `wrangler types`.

declare module 'cloudflare:workers' {
  export abstract class DurableObject<E> {
    protected ctx: DurableObjectState;
    protected env: E;
    constructor(ctx: DurableObjectState, env: E);
  }
}

interface DurableObjectState {
  storage: {
    get<V>(clave: string): Promise<V | undefined>;
    put(clave: string, valor: unknown): Promise<void>;
  };
  acceptWebSocket(ws: WebSocket): void;
  getWebSockets(): WebSocket[];
  setWebSocketAutoResponse(par: WebSocketRequestResponsePair): void;
  blockConcurrencyWhile<V>(hacer: () => Promise<V>): Promise<V>;
}

interface DurableObjectNamespace {
  idFromName(nombre: string): unknown;
  get(id: unknown): { fetch(peticion: Request): Promise<Response> };
}

declare class WebSocketRequestResponsePair { constructor(pregunta: string, respuesta: string); }
declare class WebSocketPair { 0: WebSocket; 1: WebSocket; }
interface WebSocket { serializeAttachment(valor: unknown): void; deserializeAttachment(): unknown; }
interface ResponseInit { webSocket?: WebSocket; }
