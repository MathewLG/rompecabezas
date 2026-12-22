// Pruebas de los revisores: piezas rotas a propósito, una por cada falla que deben encontrar.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { semillaDeTexto } from '../src/azar.ts';
import { piezasCuadradas, recta } from '../src/cuadradas.ts';
import { ABAJO, ARRIBA, DERECHA, IZQUIERDA, invertir, type Lado, type Pieza, type Punto } from '../src/piezas.ts';
import { aplanar, revisar, revisarCruces } from '../src/reglas.ts';

const cuadricula = (): Pieza[] => structuredClone(piezasCuadradas(semillaDeTexto('x'), 3, 3));

/** Lado que pasa por estos puntos con tramos rectos. */
const quebrada = (...puntos: [number, number][]): Lado => {
  const p: Punto[] = puntos.map(([x, y]) => ({ x, y }));
  return { inicio: p[0], curvas: p.slice(1).flatMap((q, i) => recta(p[i], q).curvas) };
};

/** Cambia un lado y también el de la vecina, para que solo falle la regla que se prueba. */
function cambiarDerecha(piezas: Pieza[], i: number, lado: Lado) {
  piezas[i].lados[DERECHA] = lado;
  piezas[i + 1].lados[IZQUIERDA] = invertir(lado);
}

const reglas = (piezas: Pieza[]) => [...new Set(revisar(piezas, 3, 3).map((p) => p.regla))];

test('una cuadrícula correcta no tiene problemas', () => {
  assert.deepEqual(revisar(cuadricula(), 3, 3), []);
});

test('una pestaña curva bien hecha no tiene problemas', () => {
  const piezas = cuadricula();
  cambiarDerecha(piezas, 3, {
    inicio: { x: 1000, y: 1000 },
    curvas: [
      { c1: { x: 1000, y: 1200 }, c2: { x: 1050, y: 1420 }, fin: { x: 1080, y: 1420 } },
      { c1: { x: 1350, y: 1250 }, c2: { x: 1350, y: 1750 }, fin: { x: 1080, y: 1580 } },
      { c1: { x: 1050, y: 1580 }, c2: { x: 1000, y: 1800 }, fin: { x: 1000, y: 2000 } },
    ],
  });
  assert.deepEqual(revisar(piezas, 3, 3), []);
});

test('forma: falta una pieza', () => {
  assert.deepEqual(reglas(cuadricula().slice(1)), ['forma']);
});

test('forma: dos piezas en el orden equivocado', () => {
  const piezas = cuadricula();
  [piezas[0], piezas[1]] = [piezas[1], piezas[0]];
  assert.deepEqual(reglas(piezas), ['forma']);
});

test('forma: contorno abierto', () => {
  const piezas = cuadricula();
  piezas[4].lados[ARRIBA].inicio = { x: 1001, y: 1000 };
  assert.deepEqual(reglas(piezas), ['forma']);
});

test('forma: coordenada que no es número y lado vacío', () => {
  const conNaN = cuadricula();
  conNaN[4].lados[ARRIBA].curvas[0].c1.x = NaN;
  assert.deepEqual(reglas(conNaN), ['forma']);
  const vacio = cuadricula();
  vacio[4].lados[ARRIBA].curvas = [];
  assert.deepEqual(reglas(vacio), ['forma']);
});

test('forma: contorno al revés', () => {
  const piezas = cuadricula();
  const [a, b, c, d] = piezas[4].lados;
  piezas[4].lados = [invertir(d), invertir(c), invertir(b), invertir(a)];
  assert.deepEqual(reglas(piezas), ['forma']);
});

test('vecinas: basta la diferencia más chica en un punto de control', () => {
  const piezas = cuadricula();
  piezas[4].lados[ABAJO].curvas[0].c1.y += 1e-9;
  assert.deepEqual(reglas(piezas), ['vecinas']);
});

test('borde: un punto de control fuera de la recta', () => {
  for (const [i, lado, eje] of [[1, ARRIBA, 'y'], [5, DERECHA, 'x'], [7, ABAJO, 'y'], [3, IZQUIERDA, 'x']] as const) {
    const piezas = cuadricula();
    piezas[i].lados[lado].curvas[0].c1[eje] += 5;
    assert.deepEqual(reglas(piezas), ['borde'], `pieza ${i}`);
  }
});

test('cruces: un lado que hace un nudo', () => {
  const piezas = cuadricula();
  cambiarDerecha(piezas, 3, quebrada([1000, 1000], [1000, 1600], [1200, 1600], [1200, 1400], [900, 1400], [900, 1700], [1000, 2000]));
  const problemas = revisar(piezas, 3, 3);
  assert.deepEqual([...new Set(problemas.map((p) => p.regla))], ['cruces']);
  assert.match(problemas[0].detalle, /consigo mismo/);
});

test('cruces: una pestaña tan grande que atraviesa otro lado de la vecina', () => {
  const piezas = cuadricula();
  cambiarDerecha(piezas, 3, quebrada([1000, 1000], [1000, 1400], [2100, 1400], [2100, 1600], [1000, 1600], [1000, 2000]));
  const problemas = revisar(piezas, 3, 3);
  assert.deepEqual(problemas.map((p) => [p.regla, p.pieza]), [['cruces', 4]]);
  assert.match(problemas[0].detalle, /derecha se cruza con el de izquierda/);
});

test('cruces: un lado que regresa sobre sí mismo', () => {
  const piezas = cuadricula();
  cambiarDerecha(piezas, 3, quebrada([1000, 1000], [1000, 1700], [1000, 1300], [1000, 2000]));
  assert.deepEqual(reglas(piezas), ['cruces']);
});

test('cruces: una curva que hace un rizo', () => {
  const piezas = cuadricula();
  cambiarDerecha(piezas, 3, {
    inicio: { x: 1000, y: 1000 },
    curvas: [{ c1: { x: 1600, y: 2600 }, c2: { x: 1600, y: 400 }, fin: { x: 1000, y: 2000 } }],
  });
  assert.ok(revisarCruces(piezas).some((p) => p.pieza === 3 && /consigo mismo/.test(p.detalle)));
});

test('aplanar respeta las puntas y pasa por el centro de la curva', () => {
  const puntos = aplanar({
    inicio: { x: 0, y: 0 },
    curvas: [{ c1: { x: 0, y: 100 }, c2: { x: 100, y: 100 }, fin: { x: 100, y: 0 } }],
  }, 2);
  assert.deepEqual(puntos, [{ x: 0, y: 0 }, { x: 50, y: 75 }, { x: 100, y: 0 }]);
});
