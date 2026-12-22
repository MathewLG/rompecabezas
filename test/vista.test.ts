import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vista } from '../cliente/vista.ts';

function crear() {
  const v = new Vista({ ancho: 15000, alto: 25000 }, 1000);
  v.pantalla = { ancho: 390, alto: 700 };
  v.verTodo();
  return v;
}
const cerca = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} y ${b}`);

test('verTodo deja la mesa completa en la pantalla', () => {
  const v = crear();
  const [a, b] = [v.aPantalla(0, 0), v.aPantalla(15000, 25000)];
  assert.ok(a.x >= 0 && a.y >= 0 && b.x <= 390 && b.y <= 700);
});

test('acercar deja quieto el punto que se señala', () => {
  const v = crear();
  const antes = v.aMesa(150, 400);
  v.acercar(3, 150, 400);
  const despues = v.aMesa(150, 400);
  cerca(antes.x, despues.x);
  cerca(antes.y, despues.y);
});

test('el acercamiento tiene límites y la mesa no se pierde de vista', () => {
  const v = crear();
  for (let i = 0; i < 50; i++) v.acercar(2);
  assert.ok(v.escala * 1000 <= 390 * 0.6 + 1e-9);
  v.mover(1e6, -1e6);
  const centro = v.aMesa(195, 350);
  assert.ok(centro.x >= -1e-6 && centro.x <= 15000 && centro.y >= 0 && centro.y <= 25000 + 1e-6);
  for (let i = 0; i < 50; i++) v.acercar(0.5);
  assert.ok(v.escala > 0.01);
});

test('mostrar trae a la vista un punto que quedó fuera', () => {
  const v = crear();
  v.acercar(8);
  v.mostrar(500, 500);
  const p = v.aPantalla(500, 500);
  assert.ok(p.x >= 0 && p.x <= 390 && p.y >= 0 && p.y <= 700);
});

test('empujar avanza solo si queda mesa de ese lado', () => {
  const v = crear();
  assert.equal(v.empujar(2, 2), false);
  v.acercar(4);
  const antes = v.aMesa(0, 0);
  assert.equal(v.empujar(195, 350), false);
  assert.equal(v.empujar(2, 350), true);
  assert.ok(v.aMesa(0, 0).x < antes.x);
  for (let i = 0; i < 1000 && v.empujar(2, 2); i++);
  cerca(v.aMesa(0, 0).x, 0);
  cerca(v.aMesa(0, 0).y, 0);
});
