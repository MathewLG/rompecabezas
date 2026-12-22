import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearAzar, semillaDeTexto, type Azar } from '../src/azar.ts';
import { crearPartida } from '../src/partida.ts';
import { CELDA } from '../src/piezas.ts';
import { Tablero, TOLERANCIA, type Partida } from '../src/tablero.ts';

/** Tira de n piezas en orden, separadas en una mesa amplia. */
const tira = (n: number): Partida => ({
  columnas: n, filas: 1, celdas: Array.from({ length: n }, (_, i) => i),
  mesa: { ancho: n * 3000, alto: 6000 },
  inicio: Array.from({ length: n }, (_, i) => ({ x: i * 3000, y: 3000 })),
});

/** Lleva la pieza que se toma a un lugar de la mesa y la suelta. */
function llevar(t: Tablero, jugador: string, pieza: number, x: number, y: number) {
  const g = t.tomar(jugador, pieza)!;
  const p = t.posicion(pieza);
  t.mover(jugador, g.dx + x - p.x, g.dy + y - p.y);
  return t.soltar(jugador);
}

test('dos vecinas soltadas cerca se unen y quedan alineadas; se mueve la que se soltó', () => {
  const t = new Tablero(tira(3));
  const fijo = t.posicion(1);
  assert.deepEqual(llevar(t, 'ana', 0, fijo.x - CELDA + TOLERANCIA, fijo.y - TOLERANCIA), { grupo: 1, unidos: [0] });
  assert.deepEqual(t.posicion(1), fijo);
  assert.deepEqual(t.posicion(0), { x: fijo.x - CELDA, y: fijo.y });
  assert.equal(t.uniones, 1);
});

test('fuera de tolerancia o sin ser vecinas no se unen', () => {
  const t = new Tablero(tira(3));
  const p = t.posicion(1);
  assert.deepEqual(llevar(t, 'ana', 0, p.x - CELDA + TOLERANCIA + 1, p.y)?.unidos, []);
  const q = t.posicion(2);
  assert.deepEqual(llevar(t, 'ana', 0, q.x - CELDA, q.y)?.unidos, []);
});

test('una pieza que cierra un hueco une los dos lados, y manda el grupo más grande', () => {
  const t = new Tablero(tira(4));
  const p = t.posicion(1);
  llevar(t, 'ana', 0, p.x - CELDA, p.y);
  llevar(t, 'ana', 3, p.x + 2 * CELDA + 80, p.y + 40);
  assert.equal(t.uniones, 1);
  assert.deepEqual(llevar(t, 'ana', 2, p.x + CELDA + 50, p.y), { grupo: 1, unidos: [2, 3] });
  assert.equal(t.completo, true);
  assert.deepEqual(t.posicion(1), p);
  assert.deepEqual(t.posicion(3), { x: p.x + 2 * CELDA, y: p.y });
});

test('el primero que toma se la queda, también si es otra pieza del mismo grupo', () => {
  const t = new Tablero(tira(3));
  const p = t.posicion(1);
  llevar(t, 'ana', 0, p.x - CELDA, p.y);
  assert.ok(t.tomar('ana', 0));
  assert.equal(t.tomar('beto', 0), null);
  assert.equal(t.tomar('beto', 1), null);
  assert.equal(t.mover('beto', 0, 0), false);
  assert.equal(t.soltar('beto'), null);
  t.soltar('ana');
  assert.ok(t.tomar('beto', 1));
});

test('nadie sostiene dos grupos a la vez', () => {
  const t = new Tablero(tira(3));
  t.tomar('ana', 0);
  assert.equal(t.tomar('ana', 2), null);
});

test('dos personas sueltan a la vez piezas que encajan: la primera no une y la segunda sí', () => {
  for (const [primera, segunda] of [['ana', 'beto'], ['beto', 'ana']]) {
    const t = new Tablero(tira(2));
    t.tomar('ana', 0);
    t.tomar('beto', 1);
    t.mover('ana', 1000, 0);
    t.mover('beto', 1100, 50);
    assert.deepEqual(t.soltar(primera)?.unidos, []);
    assert.equal(t.soltar(segunda)?.unidos.length, 1);
    assert.equal(t.completo, true);
  }
});

test('cancelar regresa la pieza sin unirla, y lo sostenido se guarda en su lugar de antes', () => {
  const t = new Tablero(tira(2));
  const antes = t.exportar();
  const g = t.tomar('ana', 0)!;
  t.mover('ana', t.grupoDePieza(1)!.dx, t.grupoDePieza(1)!.dy);
  assert.deepEqual(t.exportar().sort((a, b) => a[2][0] - b[2][0]), antes);
  t.cancelar('ana');
  assert.equal(g.dueno, null);
  assert.deepEqual(t.posicion(0), tira(2).inicio[0]);
  assert.equal(t.uniones, 0);
});

test('nada se queda fuera de la mesa, y se puede unir a una pieza de la orilla', () => {
  const t = new Tablero(tira(2));
  llevar(t, 'ana', 1, -50_000, 50_000);
  assert.deepEqual(t.posicion(1), { x: 0, y: 5000 });
  assert.equal(llevar(t, 'ana', 0, -CELDA, 5000)?.unidos.length, 1);
  assert.deepEqual([t.posicion(0), t.posicion(1)], [{ x: 0, y: 5000 }, { x: CELDA, y: 5000 }]);
});

test('ignora posiciones y piezas que no existen', () => {
  const t = new Tablero(tira(2));
  for (const pieza of [-1, 2, 0.5, NaN]) assert.equal(t.tomar('ana', pieza), null);
  t.tomar('ana', 0);
  assert.equal(t.mover('ana', NaN, 0), false);
  assert.equal(t.mover('ana', 0, Infinity), false);
});

test('rechaza partidas guardadas que no cuadran', () => {
  const p = tira(3);
  assert.throws(() => new Tablero(p, [[0, 0, [0, 1]]]), /Faltan/);
  assert.throws(() => new Tablero(p, [[0, 0, [0, 1]], [0, 0, [1, 2]]]), /repetida/);
  assert.throws(() => new Tablero(p, [[0, 0, [0, 1, 2, 3]]]), /no existe/);
  assert.throws(() => new Tablero(p, [[0.5, 0, [0, 1, 2]]]), /entera/);
});

// ---- Muchas personas al azar ----

function verificar(t: Tablero) {
  const { columnas, filas, celdas, mesa } = t.partida;
  const vistas = new Set<number>();
  for (const g of t.grupos.values()) {
    const suyas = new Set(g.piezas.map((p) => celdas[p]));
    const cola = [celdas[g.piezas[0]]];
    const alcanzadas = new Set(cola);
    while (cola.length) {
      const c = cola.pop()!;
      for (const v of [c % columnas ? c - 1 : -1, (c + 1) % columnas ? c + 1 : -1, c - columnas, c + columnas]) {
        if (suyas.has(v) && !alcanzadas.has(v)) { alcanzadas.add(v); cola.push(v); }
      }
    }
    assert.equal(alcanzadas.size, g.piezas.length, 'todas las piezas de un grupo están conectadas');
    for (const p of g.piezas) {
      assert.ok(!vistas.has(p), 'cada pieza está en un solo grupo');
      vistas.add(p);
      const { x, y } = t.posicion(p);
      const margen = g.dueno === null ? 0 : CELDA;
      assert.ok(x >= -margen && y >= -margen && x + CELDA <= mesa.ancho + margen && y + CELDA <= mesa.alto + margen, 'dentro de la mesa');
    }
  }
  assert.equal(vistas.size, columnas * filas);
}

/** Una acción cualquiera; la mitad de las veces lleva lo que sostiene cerca de donde encaja. */
function accion(t: Tablero, azar: Azar, jugador: string) {
  const g = t.sostiene(jugador);
  if (!g) return void t.tomar(jugador, azar.entero(t.partida.celdas.length));
  const que = azar.entero(10);
  if (que === 0) return void t.cancelar(jugador);
  if (que < 4) return void t.soltar(jugador);
  const otros = [...t.grupos.values()];
  const o = otros[azar.entero(otros.length)];
  const error = () => Math.round((azar.decimal() - 0.5) * 900);
  if (que < 8) t.mover(jugador, o.dx + error(), o.dy + error());
  else t.mover(jugador, azar.entero(60_000) - 30_000, azar.entero(60_000) - 30_000);
}

test('con 20 personas al azar, el tablero nunca queda inconsistente y las uniones no se deshacen', () => {
  for (let s = 0; s < 30; s++) {
    const azar = crearAzar(semillaDeTexto(`personas ${s}`));
    const t = new Tablero(crearPartida(semillaDeTexto(`mesa ${s}`), 6, 5, s % 2 === 0));
    let antes = 0;
    for (let i = 0; i < 3000 && !t.completo; i++) {
      accion(t, azar, `p${azar.entero(20)}`);
      assert.ok(t.uniones >= antes);
      antes = t.uniones;
      if (i % 25 === 0) verificar(t);
    }
    verificar(t);
    assert.ok(t.uniones > 0);
  }
});

test('las mismas acciones en el mismo orden terminan en el mismo estado, también si se guarda y se abre a la mitad', () => {
  for (let s = 0; s < 10; s++) {
    const partida = crearPartida(semillaDeTexto(`copia ${s}`), 5, 5, true);
    const [a, b] = [new Tablero(partida), new Tablero(partida)];
    const [azarA, azarB] = [crearAzar(semillaDeTexto(`c${s}`)), crearAzar(semillaDeTexto(`c${s}`))];
    for (let i = 0; i < 1500; i++) {
      accion(a, azarA, `p${azarA.entero(8)}`);
      accion(b, azarB, `p${azarB.entero(8)}`);
    }
    assert.deepEqual(a.exportar(), b.exportar());
    assert.deepEqual(new Tablero(partida, a.exportar()).exportar(), a.exportar());
  }
});

test('de cualquier estado se puede llegar a completarlo', () => {
  for (let s = 0; s < 20; s++) {
    const azar = crearAzar(semillaDeTexto(`fin ${s}`));
    const t = new Tablero(crearPartida(semillaDeTexto(`fin ${s}`), 10, 10, s % 2 === 0));
    for (let i = 0; i < 300; i++) accion(t, azar, 'ana');
    t.cancelar('ana');
    for (let i = 0; i < 100 * 100 && !t.completo; i++) {
      const g = t.tomar('ana', azar.entero(100))!;
      const o = [...t.grupos.values()][azar.entero(t.grupos.size)];
      t.mover('ana', o.dx + 100, o.dy - 100);
      t.soltar('ana');
      assert.ok(g);
    }
    assert.equal(t.completo, true);
    assert.equal(t.uniones, 99);
    verificar(t);
  }
});
