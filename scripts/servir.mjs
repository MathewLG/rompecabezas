// Sirve el juego o el taller en la red local y vuelve a compilar al guardar.
//   node scripts/servir.mjs juego | taller
// Con --construir solo compila el juego en public/generado/ y termina.
import { networkInterfaces } from 'node:os';
import { build, context } from 'esbuild';

const PAGINAS = {
  juego: { entrada: 'cliente/juego.ts', carpeta: 'public', puerto: 8787 },
  taller: { entrada: 'taller/taller.ts', carpeta: 'taller', puerto: 8788 },
};
const nombre = process.argv[2];
const pagina = PAGINAS[nombre];
if (!pagina) {
  console.error('Falta decir qué servir: juego o taller');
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
