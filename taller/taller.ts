// Dibuja lo que entrega un generador de formas y marca las piezas que rompen una regla.
// Es una herramienta local: corre el generador en el navegador, algo que el rompecabezas
// real no puede hacer porque revelaría la solución.

import { semillaDeTexto } from '../src/azar.ts';
import { piezasCuadradas } from '../src/cuadradas.ts';
import { CELDA, GeneradorPendiente, generarPiezas, type Pieza } from '../src/piezas.ts';
import { revisar, type Problema, type Regla } from '../src/reglas.ts';

const SVG = 'http://www.w3.org/2000/svg';
const MAX_LADO = 40;
const MAX_DETALLES = 5;
const GUARDADO = 'taller';

const REGLAS: Record<Regla, string> = {
  forma: 'Contornos completos y cerrados',
  vecinas: 'Bordes vecinos iguales',
  borde: 'Borde de afuera recto',
  cruces: 'Ningún lado se cruza',
};

const $ = <E extends Element>(id: string) => document.getElementById(id) as unknown as E;
const lienzo = $<HTMLElement>('lienzo');
const dibujo = $<SVGSVGElement>('dibujo');
const aviso = $<HTMLElement>('aviso');
const opciones = $<HTMLFormElement>('opciones');
const semilla = $<HTMLInputElement>('semilla');
const columnas = $<HTMLInputElement>('columnas');
const filas = $<HTMLInputElement>('filas');
const separacion = $<HTMLInputElement>('separacion');
const errorTamano = $<HTMLElement>('error-tamano');
const generadores = [...opciones.querySelectorAll<HTMLInputElement>('input[name="generador"]')];

const capa = document.createElementNS(SVG, 'g');
dibujo.append(capa);

let piezas: Pieza[] = [];
let tamano = { columnas: 0, filas: 0 };
let trazos: SVGPathElement[] = [];
/** Pantalla = tablero × escala + (x, y). */
let vista = { x: 0, y: 0, escala: 1 };

// ---- Opciones, que sobreviven a la recarga al guardar el código ----

function estaPendiente(): boolean {
  try {
    generarPiezas(semillaDeTexto(''), 1, 1);
    return false;
  } catch (e) {
    return e instanceof GeneradorPendiente;
  }
}

function leerGuardado(): Record<string, string> {
  try {
    return JSON.parse(sessionStorage.getItem(GUARDADO) ?? '{}');
  } catch {
    return {};
  }
}

function cargarOpciones() {
  const guardado = leerGuardado();
  const pendiente = estaPendiente();
  $<HTMLElement>('pendiente').hidden = !pendiente;
  const elegido = guardado.generador ?? (pendiente ? 'cuadradas' : 'tuyo');
  for (const g of generadores) g.checked = g.value === elegido;
  semilla.value = guardado.semilla ?? 'prueba 1';
  columnas.value = guardado.columnas ?? '10';
  filas.value = guardado.filas ?? '10';
  separacion.value = guardado.separacion ?? '0';
}

const guardarOpciones = () =>
  sessionStorage.setItem(GUARDADO, JSON.stringify(Object.fromEntries(new FormData(opciones))));

// ---- Dibujo ----

function trazoDe(p: Pieza): string {
  const inicio = p.lados[0].inicio;
  const curvas = p.lados.flatMap((l) => l.curvas)
    .map((c) => `C${c.c1.x} ${c.c1.y} ${c.c2.x} ${c.c2.y} ${c.fin.x} ${c.fin.y}`);
  return `M${inicio.x} ${inicio.y}${curvas.join('')}Z`;
}

const paso = () => (CELDA * Number(separacion.value)) / 100;

function separar() {
  $<HTMLOutputElement>('valor-separacion').value = `${separacion.value} %`;
  trazos.forEach((t, i) => t.setAttribute('transform', `translate(${piezas[i].columna * paso()} ${piezas[i].fila * paso()})`));
}

function mostrarReglas(problemas: Problema[] | null) {
  const grupos = (Object.keys(REGLAS) as Regla[]).map((regla) => {
    const suyos = problemas?.filter((p) => p.regla === regla) ?? [];
    const sinRevisar = !problemas || (regla !== 'forma' && problemas.some((p) => p.regla === 'forma'));
    const li = document.createElement('li');
    const nombre = document.createElement('strong');
    nombre.textContent = REGLAS[regla];
    li.append(nombre);
    if (sinRevisar || suyos.length === 0) {
      li.append(sinRevisar ? 'Sin revisar' : 'Se cumple');
      return li;
    }
    li.className = 'con-fallas';
    li.append(suyos.length === 1 ? '1 falla' : `${suyos.length} fallas`);
    const lista = document.createElement('ul');
    for (const p of suyos.slice(0, MAX_DETALLES)) {
      const detalle = document.createElement('li');
      detalle.textContent = p.pieza < 0 ? p.detalle : `Pieza ${p.pieza}: ${p.detalle}`;
      lista.append(detalle);
    }
    if (suyos.length > MAX_DETALLES) {
      const resto = document.createElement('li');
      resto.textContent = `y ${suyos.length - MAX_DETALLES} más`;
      lista.append(resto);
    }
    li.append(lista);
    return li;
  });
  $<HTMLElement>('reglas').replaceChildren(...grupos);
}

function vaciar(mensaje: string) {
  piezas = [];
  trazos = [];
  capa.replaceChildren();
  dibujo.setAttribute('aria-label', 'Sin piezas');
  aviso.textContent = mensaje;
  aviso.hidden = false;
  mostrarReglas(null);
}

function leerTamano(): { columnas: number; filas: number } | null {
  const valido = (campo: HTMLInputElement) => {
    const n = Number(campo.value);
    const ok = campo.value !== '' && Number.isInteger(n) && n >= 1 && n <= MAX_LADO;
    campo.setAttribute('aria-invalid', String(!ok));
    return ok;
  };
  const ok = [columnas, filas].map(valido).every(Boolean);
  errorTamano.hidden = ok;
  errorTamano.textContent = ok ? '' : `Columnas y filas van de 1 a ${MAX_LADO}, en enteros.`;
  return ok ? { columnas: Number(columnas.value), filas: Number(filas.value) } : null;
}

function dibujar() {
  guardarOpciones();
  const nuevo = leerTamano();
  if (!nuevo) return;
  const cambioTamano = nuevo.columnas !== tamano.columnas || nuevo.filas !== tamano.filas;
  tamano = nuevo;
  const generar = generadores.find((g) => g.checked)?.value === 'tuyo' ? generarPiezas : piezasCuadradas;

  let problemas: Problema[];
  try {
    piezas = generar(semillaDeTexto(semilla.value), tamano.columnas, tamano.filas);
    problemas = revisar(piezas, tamano.columnas, tamano.filas);
    const conFalla = new Set(problemas.map((p) => p.pieza));
    trazos = piezas.map((p, i) => {
      const t = document.createElementNS(SVG, 'path');
      t.setAttribute('d', trazoDe(p));
      t.setAttribute('class', `pieza${(p.columna + p.fila) % 2 ? ' alterna' : ''}${conFalla.has(i) ? ' falla' : ''}`);
      return t;
    });
  } catch (e) {
    if (!(e instanceof GeneradorPendiente)) console.error(e);
    vaciar(e instanceof GeneradorPendiente
      ? 'generarPiezas todavía no está escrita. Elige las cuadradas para probar la página.'
      : `El generador falló: ${e instanceof Error ? e.message : e}`);
    return;
  }

  aviso.hidden = true;
  capa.replaceChildren(...trazos);
  dibujo.setAttribute('aria-label', `${piezas.length} piezas, ${tamano.columnas} por ${tamano.filas}`);
  separar();
  mostrarReglas(problemas);
  if (cambioTamano) verTodo();
}

// ---- Vista ----

function pintarVista() {
  capa.setAttribute('transform', `translate(${vista.x} ${vista.y}) scale(${vista.escala})`);
}

const extension = (n: number) => n * CELDA + Math.max(0, n - 1) * paso();

function escalaCompleta(): number {
  const { width, height } = dibujo.getBoundingClientRect();
  return Math.min(width / extension(tamano.columnas), height / extension(tamano.filas)) * 0.92;
}

function verTodo() {
  if (!tamano.columnas) return;
  const { width, height } = dibujo.getBoundingClientRect();
  const escala = escalaCompleta();
  vista = {
    escala,
    x: (width - extension(tamano.columnas) * escala) / 2,
    y: (height - extension(tamano.filas) * escala) / 2,
  };
  pintarVista();
}

/** Acerca o aleja sin mover el punto (px, py) de la pantalla. */
function acercar(factor: number, px?: number, py?: number) {
  const { width, height } = dibujo.getBoundingClientRect();
  const x = px ?? width / 2;
  const y = py ?? height / 2;
  const minima = escalaCompleta() / 2;
  const maxima = Math.max(minima, Math.min(width, height) / CELDA * 4);
  const escala = Math.min(maxima, Math.max(minima, vista.escala * factor));
  const real = escala / vista.escala;
  vista = { escala, x: x - (x - vista.x) * real, y: y - (y - vista.y) * real };
  pintarVista();
}

function mover(dx: number, dy: number) {
  vista = { ...vista, x: vista.x + dx, y: vista.y + dy };
  pintarVista();
}

const dedos = new Map<number, { x: number; y: number }>();

/** Centro de los dedos y distancia entre los dos primeros. */
function agarre() {
  const [a, b = a] = [...dedos.values()];
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, largo: Math.hypot(a.x - b.x, a.y - b.y) };
}

dibujo.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  dibujo.setPointerCapture(e.pointerId);
  dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
  lienzo.classList.add('moviendo');
});
dibujo.addEventListener('pointermove', (e) => {
  if (!dedos.has(e.pointerId)) return;
  const antes = agarre();
  dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const ahora = agarre();
  mover(ahora.x - antes.x, ahora.y - antes.y);
  if (antes.largo > 0 && ahora.largo > 0) {
    const caja = dibujo.getBoundingClientRect();
    acercar(ahora.largo / antes.largo, ahora.x - caja.left, ahora.y - caja.top);
  }
});
for (const fin of ['pointerup', 'pointercancel'] as const) {
  dibujo.addEventListener(fin, (e) => {
    dedos.delete(e.pointerId);
    if (dedos.size === 0) lienzo.classList.remove('moviendo');
  });
}
dibujo.addEventListener('wheel', (e) => {
  e.preventDefault();
  const caja = dibujo.getBoundingClientRect();
  acercar(Math.exp(-e.deltaY * 0.002), e.clientX - caja.left, e.clientY - caja.top);
}, { passive: false });

const TECLAS: Record<string, () => void> = {
  ArrowLeft: () => mover(60, 0),
  ArrowRight: () => mover(-60, 0),
  ArrowUp: () => mover(0, 60),
  ArrowDown: () => mover(0, -60),
  '+': () => acercar(1.25),
  '=': () => acercar(1.25),
  '-': () => acercar(0.8),
  0: verTodo,
};
lienzo.addEventListener('keydown', (e) => {
  const accion = TECLAS[e.key];
  if (!accion || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  accion();
});

$('acercar').addEventListener('click', () => acercar(1.25));
$('alejar').addEventListener('click', () => acercar(0.8));
$('todo').addEventListener('click', verTodo);

// ---- Formulario ----

opciones.addEventListener('submit', (e) => e.preventDefault());
opciones.addEventListener('input', (e) => {
  if (e.target !== separacion) return dibujar();
  guardarOpciones();
  separar();
  verTodo();
});
$('otra').addEventListener('click', () => {
  semilla.value = `prueba ${crypto.getRandomValues(new Uint32Array(1))[0] % 100000}`;
  dibujar();
});

let ancho = 0;
new ResizeObserver(([{ contentRect }]) => {
  // En el teléfono, la barra del navegador cambia solo el alto: no se pierde la vista por eso.
  if (contentRect.width === ancho) return;
  ancho = contentRect.width;
  verTodo();
}).observe(dibujo);

new EventSource('/esbuild').addEventListener('change', () => location.reload());

cargarOpciones();
dibujar();
