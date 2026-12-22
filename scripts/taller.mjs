// Sirve el taller en la red local y vuelve a compilar al guardar.
import { networkInterfaces } from 'node:os';
import { context } from 'esbuild';

const puerto = Number(process.env.PORT ?? 8788);
const taller = await context({
  entryPoints: ['taller/taller.ts'],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  sourcemap: true,
  outdir: 'taller/generado',
  logLevel: 'warning',
});
await taller.watch();
await taller.serve({ servedir: 'taller', port: puerto, host: '0.0.0.0' });

console.log(`Taller en http://localhost:${puerto}`);
for (const red of Object.values(networkInterfaces()).flat()) {
  if (red?.family === 'IPv4' && !red.internal) console.log(`Desde el teléfono, en la misma red: http://${red.address}:${puerto}`);
}
