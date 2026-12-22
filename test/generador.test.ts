// Lo que debe cumplir un generador de formas.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { semillaDeTexto } from '../src/azar.ts';
import { piezasCuadradas } from '../src/cuadradas.ts';
import { ABAJO, CELDA, DERECHA, MARGEN, generarPiezas, type Generador, type Lado } from '../src/piezas.ts';
import { aplanar, revisarBorde, revisarCruces, revisarForma, revisarVecinas } from '../src/reglas.ts';

const SEMILLAS = Array.from({ length: 25 }, (_, i) => semillaDeTexto(`prueba ${i}`));
const TAMANOS = [[1, 1], [1, 5], [5, 1], [2, 2], [7, 4], [10, 10]];

function pruebasDe(nombre: string, generar: Generador) {
  const enTodos = (revisar: (piezas: ReturnType<Generador>, columnas: number, filas: number) => unknown[]) => {
    for (const [s, semilla] of SEMILLAS.entries()) {
      for (const [columnas, filas] of TAMANOS) {
        assert.deepEqual(revisar(generar(semilla, columnas, filas), columnas, filas), [], `semilla "prueba ${s}", ${columnas} × ${filas}`);
      }
    }
  };
  test(`${nombre}: la misma semilla da siempre las mismas formas`, () => {
    for (const semilla of SEMILLAS) {
      const antes = structuredClone(generar(semilla, 10, 10));
      generar(SEMILLAS[0], 3, 3);
      assert.deepEqual(generar(semilla.slice(), 10, 10), antes);
    }
  });
  test(`${nombre}: entrega todas las piezas, con el contorno cerrado`, () => enTodos(revisarForma));
  test(`${nombre}: los bordes vecinos coinciden exactamente`, () => enTodos(revisarVecinas));
  test(`${nombre}: el borde de afuera es recto`, () => enTodos(revisarBorde));
  test(`${nombre}: ningún lado se cruza consigo mismo ni con otro de su pieza`, () => enTodos(revisarCruces));
}

pruebasDe('piezasCuadradas', piezasCuadradas);
pruebasDe('generarPiezas', generarPiezas);

// Una cuadrícula cumple todo lo anterior: estas dos piden que sea un rompecabezas.

test('generarPiezas: semillas distintas dan formas distintas', () => {
  const formas = new Set(SEMILLAS.map((s) => JSON.stringify(generarPiezas(s, 4, 4))));
  assert.equal(formas.size, SEMILLAS.length);
});

test('generarPiezas: todos los lados interiores tienen pestaña', () => {
  /** Lo más que se aparta el lado de la recta entre sus puntas. */
  const saliente = (lado: Lado) => {
    const puntos = aplanar(lado);
    const [a, b] = [puntos[0], puntos[puntos.length - 1]];
    const largo = Math.hypot(b.x - a.x, b.y - a.y);
    return Math.max(...puntos.map((p) => Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / largo));
  };
  for (const semilla of SEMILLAS) {
    for (const p of generarPiezas(semilla, 10, 10)) {
      if (p.columna < 9) assert.ok(saliente(p.lados[DERECHA]) > CELDA / 10, `derecha de ${p.columna}, ${p.fila}`);
      if (p.fila < 9) assert.ok(saliente(p.lados[ABAJO]) > CELDA / 10, `abajo de ${p.columna}, ${p.fila}`);
    }
  }
});

test('generarPiezas: coordenadas enteras y ninguna pieza se sale de su recorte', () => {
  for (const semilla of SEMILLAS) {
    for (const p of generarPiezas(semilla, 10, 10)) {
      for (const lado of p.lados) {
        for (const c of lado.curvas) {
          for (const q of [c.c1, c.c2, c.fin]) {
            if (p.columna > 0 && p.columna < 9 && p.fila > 0 && p.fila < 9) assert.ok(Number.isInteger(q.x) && Number.isInteger(q.y));
          }
        }
        for (const q of aplanar(lado)) {
          const [x, y] = [q.x - p.columna * CELDA, q.y - p.fila * CELDA];
          assert.ok(Math.min(x, y) >= -MARGEN && Math.max(x, y) <= CELDA + MARGEN, `pieza ${p.columna}, ${p.fila}`);
        }
      }
    }
  }
});

test('generarPiezas: un borde no cambia si el tablero tiene más filas', () => {
  assert.deepEqual(generarPiezas(SEMILLAS[0], 6, 9).slice(0, 18), generarPiezas(SEMILLAS[0], 6, 5).slice(0, 18));
});
