import { test } from 'node:test';
import assert from 'node:assert/strict';
import { semillaDeTexto } from '../src/azar.ts';
import { crearPartida } from '../src/partida.ts';
import { CELDA } from '../src/piezas.ts';

const TAMANOS = [[10, 10], [7, 5], [5, 9], [1, 1], [3, 1]];

test('las piezas empiezan dentro de la mesa, sin encimarse y con lugar para armar', () => {
  for (const [c, f] of TAMANOS) {
    for (const vertical of [true, false]) {
      const p = crearPartida(semillaDeTexto('mesa'), c, f, vertical);
      p.inicio.forEach((a, i) => {
        assert.ok(a.x >= 0 && a.y >= 0 && a.x + CELDA <= p.mesa.ancho && a.y + CELDA <= p.mesa.alto);
        for (const b of p.inicio.slice(i + 1)) assert.ok(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) >= CELDA);
      });
      const [largo, ancho, armado] = vertical ? [p.mesa.alto, p.mesa.ancho, [f, c]] : [p.mesa.ancho, p.mesa.alto, [c, f]];
      const eje = vertical ? 'y' : 'x';
      const ocupadas = p.inicio.map((q) => q[eje]).sort((a, b) => a - b);
      const huecos = [...ocupadas, largo].map((q, i) => q - (i ? ocupadas[i - 1] + CELDA : 0));
      assert.ok(Math.max(...huecos) >= armado[0] * CELDA, `${c} × ${f}`);
      assert.ok(ancho >= armado[1] * CELDA);
    }
  }
});

test('cada semilla reparte distinto y siempre igual', () => {
  const de = (s: string) => crearPartida(semillaDeTexto(s), 10, 10, true);
  assert.deepEqual(de('a'), de('a'));
  assert.notDeepEqual(de('a').celdas, de('b').celdas);
  assert.deepEqual([...de('a').celdas].sort((x, y) => x - y), Array.from({ length: 100 }, (_, i) => i));
});

test('el lugar inicial no delata el lugar en la imagen', () => {
  let juntas = 0;
  for (let s = 0; s < 50; s++) {
    const p = crearPartida(semillaDeTexto(`fuga ${s}`), 10, 10, true);
    for (let id = 0; id < 99; id++) if (Math.abs(p.celdas[id] - p.celdas[id + 1]) === 1) juntas++;
  }
  // Al azar se espera un 2%: 99 de 4,950.
  assert.ok(juntas > 50 && juntas < 160, `${juntas} ids seguidos son piezas vecinas`);
});
