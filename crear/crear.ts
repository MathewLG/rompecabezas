// Página local que recorta las piezas de una partida nueva y se las regresa a scripts/crear.mjs.

import { abrirSecreto } from '../src/secreto.ts';
import { crearLamina } from './recortar.ts';

const estado = document.getElementById('estado')!;
try {
  const { semilla, partida } = abrirSecreto(await (await fetch('secreto')).text());
  const lamina = crearLamina(semilla, partida);
  const archivo = await new Promise<Blob | null>((listo) => lamina.toBlob(listo, 'image/webp', 0.9));
  // Safari no escribe WebP y entrega PNG sin avisar.
  if (archivo?.type !== 'image/webp') throw new Error('Este navegador no puede escribir WebP. Abre esta página con Chrome, Edge o Firefox.');
  const respuesta = await fetch('lamina', { method: 'POST', body: archivo });
  if (!respuesta.ok) throw new Error(await respuesta.text());
  estado.textContent = 'Lista. Ya puedes cerrar esta página.';
} catch (e) {
  estado.textContent = `No se creó la partida. ${e instanceof Error ? e.message : e}`;
}
