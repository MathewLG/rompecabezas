// Crea una partida: la semilla, y la lámina con las piezas ya recortadas y revueltas.
//   node scripts/crear.mjs [columnas] [filas]
// El recorte se hace en el navegador de esta máquina, que ya sabe dibujar. La página tiene la
// semilla, por eso solo se sirve a esta máquina y por una vez.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { build } from 'esbuild';
import { abrirSecreto, escribirSecreto } from '../src/secreto.ts';

const [columnas, filas] = [process.argv[2] ?? 10, process.argv[3] ?? process.argv[2] ?? 10].map(Number);
const MAXIMO = 14;
if (![columnas, filas].every((n) => Number.isInteger(n) && n >= 2 && n <= MAXIMO)) {
  // Más grande, la lámina no cabe en un lienzo de iPhone. Se parte en varias en el hito 4.
  console.error(`Columnas y filas van de 2 a ${MAXIMO}. Ejemplo: npm run crear -- 10 10`);
  process.exit(1);
}
const secreto = escribirSecreto(columnas, filas, randomBytes(32));
const { id } = abrirSecreto(secreto);

const { outputFiles } = await build({ entryPoints: ['crear/crear.ts'], bundle: true, format: 'esm', target: 'es2022', write: false });
const responder = (r, codigo, tipo, cuerpo) => r.writeHead(codigo, { 'Content-Type': tipo, 'Cache-Control': 'no-store' }).end(cuerpo);

const puerto = Number(process.env.PORT ?? 8789);
const servidor = createServer(async (p, r) => {
  // Otra página abierta en este navegador no puede pedir la semilla con un nombre que apunte aquí.
  if (p.headers.host !== `localhost:${puerto}`) return responder(r, 403, 'text/plain; charset=utf-8', `Abre http://localhost:${puerto}`);
  if (p.method === 'GET' && p.url === '/') return responder(r, 200, 'text/html; charset=utf-8', readFileSync('crear/index.html'));
  if (p.method === 'GET' && p.url === '/crear.js') return responder(r, 200, 'text/javascript; charset=utf-8', outputFiles[0].text);
  if (p.method === 'GET' && p.url === '/secreto') return responder(r, 200, 'text/plain', secreto);
  if (p.method !== 'POST' || p.url !== '/lamina') return responder(r, 404, 'text/plain; charset=utf-8', 'No encontrado');

  const partes = [];
  for await (const parte of p) partes.push(parte);
  guardar(Buffer.concat(partes));
  responder(r, 200, 'text/plain', 'ok');
  servidor.close();
  servidor.closeIdleConnections();
});

function guardar(lamina) {
  mkdirSync('secreto', { recursive: true });
  writeFileSync(`secreto/${id}.txt`, `${secreto}\n`, { mode: 0o600 });
  mkdirSync('public/generado/piezas', { recursive: true });
  writeFileSync(`public/generado/piezas/${id}.webp`, lamina);
  // Se conservan las otras variables que haya para desarrollo local.
  const otras = existsSync('.dev.vars') ? readFileSync('.dev.vars', 'utf8').split('\n').filter((l) => l && !l.startsWith('PARTIDA=')) : [];
  writeFileSync('.dev.vars', [...otras, `PARTIDA=${secreto}`, ''].join('\n'), { mode: 0o600 });
  console.log(`Partida ${id}: ${columnas * filas} piezas, lámina de ${Math.round(lamina.length / 1024)} KB.`);
  console.log(`La semilla está en secreto/${id}.txt y en .dev.vars. No se suben al repositorio.`);
}

servidor.listen(puerto, '127.0.0.1', () => console.log(`Abre http://localhost:${puerto} para recortar las piezas`));
