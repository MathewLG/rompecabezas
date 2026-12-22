// Lo que debe cumplir generarPiezas. Mientras lance GeneradorPendiente, estas pruebas
// salen como "todo" y no rompen la corrida. En cuanto devuelva piezas, cuentan como las demás.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { semillaDeTexto } from '../src/azar.ts';
import { piezasCuadradas } from '../src/cuadradas.ts';
import { ABAJO, CELDA, DERECHA, GeneradorPendiente, generarPiezas, type Generador, type Lado } from '../src/piezas.ts';
import { aplanar, revisarBorde, revisarCruces, revisarForma, revisarVecinas } from '../src/reglas.ts';

const SEMILLAS = Array.from({ length: 25 }, (_, i) => semillaDeTexto(`prueba ${i}`));
const TAMANOS = [[1, 1], [1, 5], [5, 1], [2, 2], [7, 4], [10, 10]];

function pendiente(): string | false {
  try {
    generarPiezas(SEMILLAS[0], 2, 2);
  } catch (e) {
    if (e instanceof GeneradorPendiente) return 'falta escribir generarPiezas';
  }
  return false;
}

function pruebasDe(nombre: string, generar: Generador, todo: string | false) {
  const enTodos = (revisar: (piezas: ReturnType<Generador>, columnas: number, filas: number) => unknown[]) => {
    for (const [s, semilla] of SEMILLAS.entries()) {
      for (const [columnas, filas] of TAMANOS) {
        assert.deepEqual(revisar(generar(semilla, columnas, filas), columnas, filas), [], `semilla "prueba ${s}", ${columnas} × ${filas}`);
      }
    }
  };
  test(`${nombre}: la misma semilla da siempre las mismas formas`, { todo }, () => {
    for (const semilla of SEMILLAS) {
      const antes = structuredClone(generar(semilla, 10, 10));
      generar(SEMILLAS[0], 3, 3);
      assert.deepEqual(generar(semilla.slice(), 10, 10), antes);
    }
  });
  test(`${nombre}: entrega todas las piezas, con el contorno cerrado`, { todo }, () => enTodos(revisarForma));
  test(`${nombre}: los bordes vecinos coinciden exactamente`, { todo }, () => enTodos(revisarVecinas));
  test(`${nombre}: el borde de afuera es recto`, { todo }, () => enTodos(revisarBorde));
  test(`${nombre}: ningún lado se cruza consigo mismo ni con otro de su pieza`, { todo }, () => enTodos(revisarCruces));
}

pruebasDe('piezasCuadradas', piezasCuadradas, false);
pruebasDe('generarPiezas', generarPiezas, pendiente());

// Una cuadrícula cumple todo lo anterior: estas dos piden que sea un rompecabezas.

test('generarPiezas: semillas distintas dan formas distintas', { todo: pendiente() }, () => {
  const formas = new Set(SEMILLAS.map((s) => JSON.stringify(generarPiezas(s, 4, 4))));
  assert.equal(formas.size, SEMILLAS.length);
});

test('generarPiezas: todos los lados interiores tienen pestaña', { todo: pendiente() }, () => {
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
