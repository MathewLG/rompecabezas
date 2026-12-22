// Reglas que debe cumplir cualquier generador de formas. Las usan las pruebas y el taller.

import { ARRIBA, ABAJO, CELDA, DERECHA, IZQUIERDA, invertir, type Lado, type Pieza, type Punto } from './piezas.ts';

export type Regla = 'forma' | 'vecinas' | 'borde' | 'cruces';

export interface Problema {
  regla: Regla;
  /** Índice en la lista de piezas; -1 si el problema es de la lista completa. */
  pieza: number;
  detalle: string;
}

export const NOMBRE_LADO = ['arriba', 'derecha', 'abajo', 'izquierda'];

/** Segmentos en que se corta cada curva para buscar cruces. Un cruce más chico que un segmento puede escaparse. */
const TRAMOS = 24;

const iguales = (a: Punto, b: Punto) => a.x === b.x && a.y === b.y;
const finDe = (lado: Lado) => lado.curvas[lado.curvas.length - 1].fin;
const puntosDe = (lado: Lado) => [lado.inicio, ...lado.curvas.flatMap((c) => [c.c1, c.c2, c.fin])];

/** El lado como línea quebrada, sin puntos repetidos seguidos. */
export function aplanar(lado: Lado, tramos = TRAMOS): Punto[] {
  const salida = [lado.inicio];
  let a = lado.inicio;
  for (const { c1, c2, fin } of lado.curvas) {
    for (let i = 1; i <= tramos; i++) {
      const t = i / tramos;
      const u = 1 - t;
      const mezcla = (e: 'x' | 'y') => u * u * u * a[e] + 3 * u * u * t * c1[e] + 3 * u * t * t * c2[e] + t * t * t * fin[e];
      const p = i === tramos ? fin : { x: mezcla('x'), y: mezcla('y') };
      if (!iguales(p, salida[salida.length - 1])) salida.push(p);
    }
    a = fin;
  }
  return salida;
}

/** Cuántas piezas hay, en qué orden, y que cada contorno esté cerrado y en el sentido del reloj. */
export function revisarForma(piezas: Pieza[], columnas: number, filas: number): Problema[] {
  const problemas: Problema[] = [];
  const falla = (pieza: number, detalle: string) => problemas.push({ regla: 'forma', pieza, detalle });
  if (piezas.length !== columnas * filas) falla(-1, `hay ${piezas.length} piezas y deben ser ${columnas * filas}`);
  piezas.forEach((p, i) => {
    if (p.columna !== i % columnas || p.fila !== Math.floor(i / columnas)) {
      falla(i, `dice columna ${p.columna}, fila ${p.fila}, y no es su lugar en la lista`);
    }
    if (p.lados.length !== 4) return falla(i, `tiene ${p.lados.length} lados`);
    const vacio = p.lados.findIndex((l) => l.curvas.length === 0);
    if (vacio >= 0) return falla(i, `su lado de ${NOMBRE_LADO[vacio]} no tiene curvas`);
    if (!p.lados.flatMap(puntosDe).every((q) => Number.isFinite(q.x) && Number.isFinite(q.y))) {
      return falla(i, 'tiene coordenadas que no son números');
    }
    p.lados.forEach((l, k) => {
      const siguiente = (k + 1) % 4;
      if (!iguales(finDe(l), p.lados[siguiente].inicio)) {
        falla(i, `el lado de ${NOMBRE_LADO[k]} no termina donde empieza el de ${NOMBRE_LADO[siguiente]}`);
      }
    });
    const contorno = p.lados.flatMap((l) => aplanar(l));
    const area = contorno.reduce((s, a, k) => {
      const b = contorno[(k + 1) % contorno.length];
      return s + a.x * b.y - b.x * a.y;
    }, 0);
    if (area <= 0) falla(i, 'su contorno no va en el sentido del reloj');
  });
  return problemas;
}

/** El lado derecho de cada pieza es el izquierdo de su vecina, número por número, y lo mismo abajo y arriba. */
export function revisarVecinas(piezas: Pieza[], columnas: number, filas: number): Problema[] {
  const problemas: Problema[] = [];
  const comparar = (i: number, lado: number, j: number, otro: number) => {
    const a = puntosDe(piezas[i].lados[lado]);
    const b = puntosDe(invertir(piezas[j].lados[otro]));
    if (a.length !== b.length || !a.every((p, k) => iguales(p, b[k]))) {
      problemas.push({ regla: 'vecinas', pieza: i, detalle: `su lado de ${NOMBRE_LADO[lado]} no coincide con el de la pieza ${j}` });
    }
  };
  for (let f = 0; f < filas; f++) {
    for (let c = 0; c < columnas; c++) {
      const i = f * columnas + c;
      if (c + 1 < columnas) comparar(i, DERECHA, i + 1, IZQUIERDA);
      if (f + 1 < filas) comparar(i, ABAJO, i + columnas, ARRIBA);
    }
  }
  return problemas;
}

/** Los lados de afuera caen sobre el rectángulo del tablero, también en sus puntos de control. */
export function revisarBorde(piezas: Pieza[], columnas: number, filas: number): Problema[] {
  const problemas: Problema[] = [];
  const ancho = columnas * CELDA;
  const alto = filas * CELDA;
  piezas.forEach((p, i) => {
    const revisar = (toca: boolean, lado: number, eje: 'x' | 'y', valor: number) => {
      if (!toca) return;
      const fuera = puntosDe(p.lados[lado]).find((q) => q[eje] !== valor);
      if (fuera) problemas.push({ regla: 'borde', pieza: i, detalle: `su lado de ${NOMBRE_LADO[lado]} pasa por ${eje} = ${fuera[eje]} y debe ser ${valor}` });
    };
    revisar(p.fila === 0, ARRIBA, 'y', 0);
    revisar(p.columna === columnas - 1, DERECHA, 'x', ancho);
    revisar(p.fila === filas - 1, ABAJO, 'y', alto);
    revisar(p.columna === 0, IZQUIERDA, 'x', 0);
  });
  return problemas;
}

interface Segmento { a: Punto; b: Punto; lado: number; orden: number }

const giro = (a: Punto, b: Punto, c: Punto) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));

const enCaja = (p: Punto, s: Segmento) =>
  p.x >= Math.min(s.a.x, s.b.x) && p.x <= Math.max(s.a.x, s.b.x) && p.y >= Math.min(s.a.y, s.b.y) && p.y <= Math.max(s.a.y, s.b.y);

/** Se cruzan o se tocan. */
function seTocan(s: Segmento, t: Segmento): boolean {
  const [g1, g2, g3, g4] = [giro(s.a, s.b, t.a), giro(s.a, s.b, t.b), giro(t.a, t.b, s.a), giro(t.a, t.b, s.b)];
  if (g1 !== g2 && g3 !== g4) return true;
  return (g1 === 0 && enCaja(t.a, s)) || (g2 === 0 && enCaja(t.b, s)) || (g3 === 0 && enCaja(s.a, t)) || (g4 === 0 && enCaja(s.b, t));
}

/** t sigue a s y regresa por encima de él. */
const seDobla = (s: Segmento, t: Segmento) =>
  giro(s.a, s.b, t.b) === 0 && (s.b.x - s.a.x) * (t.b.x - t.a.x) + (s.b.y - s.a.y) * (t.b.y - t.a.y) < 0;

/** Ningún lado se cruza ni se toca consigo mismo o con otro de la misma pieza, salvo en las esquinas. */
export function revisarCruces(piezas: Pieza[]): Problema[] {
  const problemas: Problema[] = [];
  piezas.forEach((p, i) => {
    const segmentos: Segmento[] = [];
    p.lados.forEach((l, lado) => {
      const puntos = aplanar(l);
      for (let k = 1; k < puntos.length; k++) segmentos.push({ a: puntos[k - 1], b: puntos[k], lado, orden: segmentos.length });
    });
    const n = segmentos.length;
    const vistos = new Set<string>();
    const izquierda = (s: Segmento) => Math.min(s.a.x, s.b.x);
    const derecha = (s: Segmento) => Math.max(s.a.x, s.b.x);
    const porX = [...segmentos].sort((s, t) => izquierda(s) - izquierda(t));
    for (let k = 0; k < n; k++) {
      for (let m = k + 1; m < n && izquierda(porX[m]) <= derecha(porX[k]); m++) {
        const [s, t] = porX[k].orden < porX[m].orden ? [porX[k], porX[m]] : [porX[m], porX[k]];
        const choca = t.orden === s.orden + 1 ? seDobla(s, t)
          : s.orden === 0 && t.orden === n - 1 ? seDobla(t, s)
          : seTocan(s, t);
        const par = `${s.lado}-${t.lado}`;
        if (!choca || vistos.has(par)) continue;
        vistos.add(par);
        problemas.push({
          regla: 'cruces',
          pieza: i,
          detalle: s.lado === t.lado
            ? `su lado de ${NOMBRE_LADO[s.lado]} se cruza consigo mismo`
            : `su lado de ${NOMBRE_LADO[s.lado]} se cruza con el de ${NOMBRE_LADO[t.lado]}`,
        });
      }
    }
  });
  return problemas;
}

/** Todas las reglas. Si falla la forma no se revisan las demás, porque la suponen correcta. */
export function revisar(piezas: Pieza[], columnas: number, filas: number): Problema[] {
  const forma = revisarForma(piezas, columnas, filas);
  if (forma.length > 0) return forma;
  return [
    ...revisarVecinas(piezas, columnas, filas),
    ...revisarBorde(piezas, columnas, filas),
    ...revisarCruces(piezas),
  ];
}
