import { test } from 'node:test';
import assert from 'node:assert/strict';
import { invertir, type Lado } from '../src/piezas.ts';

const lado: Lado = {
  inicio: { x: 0, y: 0 },
  curvas: [
    { c1: { x: 1, y: 1 }, c2: { x: 2, y: 2 }, fin: { x: 3, y: 0 } },
    { c1: { x: 4, y: -1 }, c2: { x: 5, y: -2 }, fin: { x: 6, y: 0 } },
  ],
};

test('invertir recorre el mismo lado desde la otra punta', () => {
  assert.deepEqual(invertir(lado), {
    inicio: { x: 6, y: 0 },
    curvas: [
      { c1: { x: 5, y: -2 }, c2: { x: 4, y: -1 }, fin: { x: 3, y: 0 } },
      { c1: { x: 2, y: 2 }, c2: { x: 1, y: 1 }, fin: { x: 0, y: 0 } },
    ],
  });
});

test('invertir dos veces devuelve el lado original', () => {
  assert.deepEqual(invertir(invertir(lado)), lado);
});
