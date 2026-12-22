import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Replica, type Suceso } from '../cliente/replica.ts';
import { crearAzar, semillaDeTexto } from '../src/azar.ts';
import { INACTIVO_MS, LOTE_MS, Motor, SOSTENER_MS } from '../src/motor.ts';
import { crearPartida } from '../src/partida.ts';
import { CELDA } from '../src/piezas.ts';
import type { DelTablero } from '../src/protocolo.ts';
import { Tablero, type Guardado } from '../src/tablero.ts';

/** Un tablero y sus navegadores, con una red donde cada mensaje tarda lo que se le pida. */
class Mundo {
  reloj = 0;
  guardado: Guardado | null = null;
  veces = 0;
  readonly motor: Motor;
  readonly personas: Persona[] = [];
  private siguiente = 1;
  private readonly partida;

  constructor(semilla: string, columnas = 5, filas = 4) {
    this.partida = crearPartida(semillaDeTexto(semilla), columnas, filas, true);
    this.motor = this.crearMotor();
  }

  private crearMotor(): Motor {
    const tablero = new Tablero(this.partida);
    return new Motor('prueba', tablero, {
      ahora: () => this.reloj,
      guardar: () => { this.guardado = tablero.exportar(); this.veces++; },
    });
  }

  entrar(): Persona {
    const p = new Persona(this);
    this.personas.push(p);
    p.conectar(this.siguiente++);
    return p;
  }

  reconectar(p: Persona) { p.conectar(this.siguiente++); }

  /** Entrega todo lo que está en camino. */
  calmar() {
    let hubo = true;
    while (hubo) {
      hubo = false;
      for (const p of this.personas) while (p.subir() || p.bajar()) hubo = true;
    }
  }

  pasar(ms: number) {
    this.reloj += ms;
    this.motor.revisar();
  }

  /** Todas las copias son iguales al tablero, también en lo que dibujan. */
  revisarIguales() {
    const verdad = JSON.stringify(this.motor.grupos());
    for (const p of this.personas.filter((q) => q.id)) {
      assert.equal(JSON.stringify([...p.replica.grupos.values()].map(({ g, x, y, piezas, d }) => ({ g, x, y, piezas, d }))), verdad);
      assert.equal(p.replica.esperando, false);
      assert.equal(p.replica.personas, this.motor.personas);
      if (!p.replica.enMano()) {
        for (const g of p.replica.grupos.values()) assert.deepEqual(p.replica.lugar(g), { x: g.x, y: g.y });
      }
    }
  }
}

class Persona {
  id = 0;
  cerrada: string | null = null;
  sucesos: Suceso[] = [];
  readonly replica: Replica;
  private ida: string[] = [];
  private vuelta: string[] = [];
  private readonly mundo: Mundo;

  constructor(mundo: Mundo) {
    this.mundo = mundo;
    this.replica = new Replica((m) => this.ida.push(JSON.stringify(m)), () => mundo.reloj);
  }

  conectar(id: number) {
    this.id = id;
    this.ida = [];
    const vuelta: string[] = [];
    this.vuelta = vuelta;
    this.mundo.motor.entrar({ id, enviar: (t) => vuelta.push(t), cerrar: (_, razon) => { this.cerrada = razon; } });
  }

  /** El navegador pierde la conexión. */
  cortar() {
    this.mundo.motor.salir(this.id);
    this.id = 0;
    this.ida = [];
    this.vuelta = [];
    this.replica.desconectar();
  }

  subir(): boolean {
    const m = this.ida.shift();
    if (m !== undefined) this.mundo.motor.recibir(this.id, m);
    return m !== undefined;
  }

  bajar(): boolean {
    const m = this.vuelta.shift();
    if (m === undefined) return false;
    const s = this.replica.recibir(JSON.parse(m) as DelTablero);
    if (s) this.sucesos.push(s);
    return true;
  }
}

function dos(semilla = 'dos') {
  const m = new Mundo(semilla);
  const [a, b] = [m.entrar(), m.entrar()];
  m.calmar();
  return { m, a, b };
}

/** Dos piezas vecinas y dónde poner la segunda para que encaje con la primera. */
function vecinas(m: Mundo) {
  const { celdas } = m.motor.tablero.partida;
  const [p, q] = [celdas.indexOf(0), celdas.indexOf(1)];
  const enP = m.motor.tablero.posicion(p);
  return { p, q, x: enP.x + CELDA, y: enP.y };
}

test('si dos toman la misma pieza a la vez, gana la primera que llega y a la otra se le regresa', () => {
  const { m, a, b } = dos();
  const inicio = a.replica.posicion(7);
  assert.ok(a.replica.tomar(7));
  assert.ok(b.replica.tomar(7));
  b.replica.llevar(inicio.x + 2000, inicio.y + 2000);
  b.subir();
  m.calmar();
  assert.equal(m.motor.tablero.sostiene(String(b.id))?.id, 7);
  assert.equal(a.replica.enMano(), null);
  assert.deepEqual(a.sucesos.at(-1), { t: 'ganada' });
  assert.equal(a.replica.tomar(7), false);
  b.replica.soltar();
  m.calmar();
  m.revisarIguales();
});

test('quien pierde la pieza ya la había soltado: no la mueve ni descuadra lo que sigue', () => {
  const { m, a, b } = dos();
  a.replica.tomar(3);
  b.replica.tomar(3);
  b.replica.llevar(0, 0);
  b.replica.soltar();
  b.replica.tomar(4);
  a.subir();
  b.subir();
  while (b.sucesos.at(-1)?.t !== 'ganada') assert.ok(b.bajar());
  assert.deepEqual(b.replica.posicion(3), m.motor.tablero.posicion(3), 'regresa en cuanto se sabe, sin esperar lo demás');
  m.calmar();
  assert.equal(b.replica.enMano()?.g, 4);
  assert.equal(m.motor.tablero.sostiene(String(a.id))?.id, 3);
  m.revisarIguales();
});

test('se puede volver a tomar lo que se acaba de soltar sin esperar la respuesta, aunque se una', () => {
  const { m, a } = dos();
  const { p, q, x, y } = vecinas(m);
  a.replica.tomar(q);
  a.replica.llevar(x + 40, y - 40);
  a.replica.soltar();
  assert.ok(a.replica.tomar(q));
  m.calmar();
  assert.equal(a.replica.grupoDePieza(p), a.replica.grupoDePieza(q));
  assert.equal(a.replica.enMano()?.piezas.length, 2);
  a.replica.soltar();
  m.calmar();
  m.revisarIguales();
});

test('dos sueltan a la vez piezas que encajan: se unen una vez y todos ven lo mismo', () => {
  const { m, a, b } = dos();
  const { p, q } = vecinas(m);
  a.replica.tomar(p);
  b.replica.tomar(q);
  m.calmar();
  a.replica.llevar(5000, 9000);
  b.replica.llevar(6100, 8900);
  a.replica.soltar();
  b.replica.soltar();
  m.calmar();
  assert.equal(m.motor.tablero.uniones, 1);
  assert.deepEqual(a.replica.posicion(p), { x: 5000, y: 9000 });
  assert.deepEqual(a.replica.posicion(q), { x: 6000, y: 9000 });
  m.revisarIguales();
});

test('al desconectarse, lo que sostenía regresa a su lugar y otra persona lo puede tomar', () => {
  const { m, a, b } = dos();
  const inicio = b.replica.posicion(2);
  a.replica.tomar(2);
  a.replica.llevar(9000, 9000);
  m.pasar(300);
  a.replica.avisar();
  m.calmar();
  assert.notDeepEqual(b.replica.posicion(2), inicio);
  assert.equal(b.replica.tomar(2), false);
  a.cortar();
  m.calmar();
  assert.deepEqual(b.replica.posicion(2), inicio);
  assert.ok(b.replica.tomar(2));
  m.reconectar(a);
  m.calmar();
  m.revisarIguales();
});

test('un agarre olvidado caduca, y moverlo solo lo alarga hasta el máximo', () => {
  const { m, a, b } = dos();
  a.replica.tomar(1);
  m.calmar();
  assert.equal(m.motor.siguiente(), INACTIVO_MS);
  m.pasar(INACTIVO_MS - 1);
  assert.ok(m.motor.tablero.sostiene(String(a.id)));
  m.pasar(1);
  m.calmar();
  assert.deepEqual(a.sucesos.at(-1), { t: 'caduco' });
  assert.equal(a.replica.enMano(), null);

  b.replica.tomar(1);
  let pasos = 0;
  while (b.replica.enMano() && pasos < 100) {
    b.replica.llevar(4000 + pasos * 10, 4000);
    m.calmar();
    m.pasar(10_000);
    m.calmar();
    pasos++;
  }
  assert.equal(pasos, SOSTENER_MS / 10_000);
  m.revisarIguales();
});

test('si caduca justo cuando se suelta y se vuelve a tomar, no se pierde lo nuevo', () => {
  const { m, a } = dos();
  a.replica.tomar(1);
  m.calmar();
  a.replica.soltar();
  a.replica.tomar(1);
  m.pasar(INACTIVO_MS);
  m.calmar();
  assert.equal(a.replica.enMano()?.g, 1);
  assert.ok(m.motor.tablero.sostiene(String(a.id)));
  m.revisarIguales();
});

test('las uniones se guardan al momento y las posiciones por lote', () => {
  const { m, a } = dos();
  const { q, x, y } = vecinas(m);
  a.replica.tomar(q);
  a.replica.llevar(0, 0);
  a.replica.soltar();
  m.calmar();
  assert.equal(m.veces, 0);
  assert.equal(m.motor.siguiente(), LOTE_MS);
  m.pasar(LOTE_MS);
  assert.equal(m.veces, 1);
  assert.equal(m.motor.siguiente(), null);
  a.replica.tomar(q);
  a.replica.llevar(x, y);
  a.replica.soltar();
  m.calmar();
  assert.equal(m.veces, 2);
  assert.equal(new Tablero(m.motor.tablero.partida, m.guardado!).uniones, 1);
});

test('lo que se manda no dice el lugar de una pieza suelta en la imagen', () => {
  const m = new Mundo('secreto');
  const p = m.entrar();
  m.calmar();
  const { inicio } = m.motor.tablero.partida;
  assert.equal(p.replica.partida, 'prueba');
  for (const g of p.replica.grupos.values()) {
    assert.deepEqual(Object.keys(g).sort(), ['d', 'g', 'piezas', 'x', 'y']);
    assert.deepEqual(g.piezas, [[g.g, 0, 0]]);
    assert.deepEqual({ x: g.x, y: g.y }, inicio[g.g]);
  }
});

test('la basura y las ráfagas cierran la conexión, y sueltan lo que sostenía', () => {
  const malos = ['', '{', 'null', '[]', '{"t":"tomar"}', '{"t":"tomar","p":-1}', '{"t":"tomar","p":20}', '{"t":"tomar","p":1.5}',
    '{"t":"soltar","p":1,"x":"0","y":0}', '{"t":"soltar","p":1,"x":1e999,"y":0}', '{"t":"otra","p":1}', new ArrayBuffer(4), ' '.repeat(5000)];
  for (const malo of malos) {
    const { m, a } = dos();
    a.replica.tomar(1);
    m.calmar();
    m.motor.recibir(a.id, malo);
    assert.equal(a.cerrada, 'mensaje no válido', String(malo));
    assert.equal(m.motor.tablero.grupoDePieza(1)!.dueno, null);
    assert.equal(m.motor.personas, 1);
  }
  const { m, a } = dos();
  for (let i = 0; i < 31; i++) m.motor.recibir(a.id, '{"t":"mover","p":1,"x":0,"y":0}');
  assert.equal(a.cerrada, 'demasiados mensajes');
});

test('con 12 personas, red lenta, cortes y caducidad, todas las copias terminan iguales', () => {
  let uniones = 0;
  let negadas = 0;
  let caducadas = 0;
  let cortes = 0;
  for (let ronda = 0; ronda < 40; ronda++) {
    const azar = crearAzar(semillaDeTexto(`red-${ronda}`));
    const m = new Mundo(`red-${ronda}`);
    for (let i = 0; i < 12; i++) m.entrar();
    m.calmar();
    let antes = 0;
    for (let paso = 0; paso < 3000; paso++) {
      const p = m.personas[azar.entero(12)];
      const r = p.replica;
      const que = azar.entero(100);
      if (!p.id) {
        if (que < 20) m.reconectar(p);
      } else if (que < 34) p.subir();
      else if (que < 68) p.bajar();
      else if (que === 68 && azar.entero(4) === 0) { p.cortar(); cortes++; }
      else if (que === 69 && azar.entero(5) === 0) m.pasar(INACTIVO_MS);
      else if (r.piezas === 0) continue;
      else if (que < 80) r.tomar(azar.entero(20));
      else if (que < 90) {
        if (r.tomada === null) continue;
        // La mitad de las veces, cerca de una vecina; la otra, a donde sea.
        const { celdas } = m.motor.tablero.partida;
        const vecina = celdas.indexOf((celdas[r.tomada] + 1) % 20);
        const q = r.posicion(vecina);
        if (azar.entero(2)) r.llevar(q.x - CELDA + azar.entero(400) - 200, q.y + azar.entero(400) - 200);
        else r.llevar(azar.entero(12000) - 1500, azar.entero(16000) - 1500);
      } else if (que < 98) r.soltar();
      else r.cancelar();
      m.pasar(azar.entero(120));
      assert.ok(m.motor.tablero.uniones >= antes, 'una unión se deshizo');
      antes = m.motor.tablero.uniones;
    }
    m.calmar();
    m.revisarIguales();
    assert.ok(m.personas.every((p) => p.cerrada === null));
    uniones += antes;
    const sucesos = m.personas.flatMap((p) => p.sucesos);
    negadas += sucesos.filter((s) => s.t === 'ganada').length;
    caducadas += sucesos.filter((s) => s.t === 'caduco').length;
  }
  // Si algo de esto fuera cero, la prueba no estaría probando lo que dice.
  for (const [nombre, n] of Object.entries({ uniones, negadas, caducadas, cortes })) assert.ok(n > 20, `${nombre}: ${n}`);
});
