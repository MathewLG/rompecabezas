// Entrada al servidor. Los archivos de public/ los sirve Cloudflare antes de llegar aquí;
// este código solo recibe /ws y lo pasa al tablero, que es uno para todo el mundo.

import { Sala, type Env } from './sala.ts';

export { Sala };

export default {
  async fetch(peticion: Request, env: Env): Promise<Response> {
    const url = new URL(peticion.url);
    if (url.pathname !== '/ws') return new Response('No encontrado', { status: 404 });
    if (peticion.headers.get('Upgrade') !== 'websocket') return new Response('Aquí se entra con WebSocket', { status: 426 });
    // Otra página no puede usar a sus visitantes para entrar al tablero.
    const origen = peticion.headers.get('Origin');
    if (!origen || !URL.canParse(origen) || new URL(origen).host !== url.host) return new Response('Origen no permitido', { status: 403 });
    return env.SALA.get(env.SALA.idFromName('principal')).fetch(peticion);
  },
};
