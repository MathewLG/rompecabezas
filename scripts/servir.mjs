// Compila las páginas.
//   node scripts/servir.mjs taller             sirve el taller y vuelve a compilar al guardar
//   node scripts/servir.mjs juego --construir  compila el juego en public/generado/ y termina
// El juego necesita el tablero compartido, así que lo sirve wrangler (`npm run dev`).
import { networkInterfaces } from 'node:os';
import { build, context } from 'esbuild';

const PAGINAS = {
  juego: { entrada: 'cliente/juego.ts', carpeta: 'public' },
  taller: { entrada: 'taller/taller.ts', carpeta: 'taller', puerto: 8788 },
};
const nombre = process.argv[2];
const pagina = PAGINAS[nombre];
if (!pagina || (nombre === 'juego' && !process.argv.includes('--construir'))) {
  console.error('Falta decir qué compilar: taller, o juego --construir');
  process.exit(1);
}

const opciones = {
  entryPoints: [pagina.entrada],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  sourcemap: true,
  outdir: `${pagina.carpeta}/generado`,
  logLevel: 'warning',
};

if (process.argv.includes('--construir')) {
  await build({ ...opciones, minify: true });
} else {
  const puerto = Number(process.env.PORT ?? pagina.puerto);
  const contexto = await context(opciones);
  await contexto.watch();
  await contexto.serve({ servedir: pagina.carpeta, port: puerto, host: '0.0.0.0' });
  console.log(`${nombre} en http://localhost:${puerto}`);
  for (const red of Object.values(networkInterfaces()).flat()) {
    if (red?.family === 'IPv4' && !red.internal) console.log(`Desde el teléfono, en la misma red: http://${red.address}:${puerto}`);
  }
}
