import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chacha20Bloque, crearAzar, semillaDeTexto, sha256 } from '../src/azar.ts';

const hex = (b: Uint8Array) => Buffer.from(b).toString('hex');

test('SHA-256 coincide con el de Node para largos alrededor del bloque', () => {
  for (const largo of [0, 1, 55, 56, 63, 64, 65, 200]) {
    const datos = new Uint8Array(largo).map((_, i) => i * 7);
    assert.equal(hex(sha256(datos)), createHash('sha256').update(datos).digest('hex'), `largo ${largo}`);
  }
});

test('ChaCha20 da el bloque del RFC 8439, sección 2.3.2', () => {
  const llave = new Uint8Array(32).map((_, i) => i);
  const nonce = new Uint8Array(Buffer.from('000000090000004a00000000', 'hex'));
  assert.equal(hex(chacha20Bloque(llave, 1, nonce)),
    '10f1e7e4d13b5915500fdd1fa32071c4c7d1f4c733c068030422aa9ac3d46c4e'
    + 'd2826446079faa0914c2d705d98b02a2b5129cd1de164eb9cbd083e8a2503c4e');
});

test('la misma semilla y flujo dan la misma secuencia; otro flujo u otra semilla, no', () => {
  const secuencia = (texto: string, flujo: number) => {
    const azar = crearAzar(semillaDeTexto(texto), flujo);
    return Array.from({ length: 40 }, () => azar.entero(1_000_000));
  };
  assert.deepEqual(secuencia('a', 3), secuencia('a', 3));
  assert.notDeepEqual(secuencia('a', 3), secuencia('a', 4));
  assert.notDeepEqual(secuencia('a', 3), secuencia('b', 3));
});

test('entero y decimal se quedan en su rango y cubren todos los valores', () => {
  const azar = crearAzar(semillaDeTexto('rango'));
  const vistos = new Set<number>();
  for (let i = 0; i < 2000; i++) {
    vistos.add(azar.entero(6));
    const d = azar.decimal();
    assert.ok(d >= 0 && d < 1);
  }
  assert.deepEqual([...vistos].sort(), [0, 1, 2, 3, 4, 5]);
});

test('rechaza semillas, rangos y flujos no válidos', () => {
  assert.throws(() => crearAzar(new Uint8Array(4)), /32 bytes/);
  assert.throws(() => crearAzar(semillaDeTexto('x'), -1), RangeError);
  assert.throws(() => crearAzar(semillaDeTexto('x')).entero(0), RangeError);
});
