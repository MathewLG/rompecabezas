import { test } from 'node:test';
import assert from 'node:assert/strict';
import { semillaDeTexto } from '../src/azar.ts';
import { abrirSecreto, escribirSecreto } from '../src/secreto.ts';

test('el secreto se abre igual que como se escribió', () => {
  const semilla = semillaDeTexto('secreto');
  const s = abrirSecreto(escribirSecreto(12, 7, semilla));
  assert.deepEqual(s.semilla, semilla);
  assert.deepEqual([s.partida.columnas, s.partida.filas, s.partida.celdas.length], [12, 7, 84]);
  assert.match(s.id, /^[0-9a-f]{16}$/);
});

test('el nombre público cambia con la semilla y no la contiene', () => {
  const [a, b] = ['a', 'b'].map((t) => escribirSecreto(10, 10, semillaDeTexto(t)));
  assert.notEqual(abrirSecreto(a).id, abrirSecreto(b).id);
  assert.ok(!a.includes(abrirSecreto(a).id));
});

test('un secreto mal escrito se rechaza sin repetirlo en el error', () => {
  const hex = 'ab'.repeat(32);
  for (const malo of [undefined, '', hex, `0x10:${hex}`, `10x10:${hex}0`, `10x10:${hex.toUpperCase()}`, ` 10x10:${hex}`]) {
    assert.throws(() => abrirSecreto(malo), (e: Error) => /PARTIDA/.test(e.message) && !e.message.includes('abab') && !e.message.includes('ABAB'));
  }
});
