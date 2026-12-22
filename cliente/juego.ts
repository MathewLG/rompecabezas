// El juego de una persona: junta el tablero, los recortes, la vista y los controles.

import { CELDA, generarPiezas } from '../src/piezas.ts';
import { crearPartida } from '../src/partida.ts';
import { Tablero, type Grupo } from '../src/tablero.ts';
import { escucharGestos } from './gestos.ts';
import { guardarPartida, leerPartida, type PartidaGuardada } from './guardado.ts';
import { pintarImagen } from './imagen.ts';
import { Recortes } from './recortes.ts';
import { Vista } from './vista.ts';

const COLUMNAS = 10;
const FILAS = 10;
const PIXELES_POR_CELDA = 160;
const YO = 'yo';
/** Duración del acomodo al unir o regresar, y del brillo de la unión. */
const ACOMODO_MS = 160;
const BRILLO_MS = 450;

const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
const lienzo = $<HTMLCanvasElement>('mesa');
const ctx = lienzo.getContext('2d')!;
const sinMovimiento = matchMedia('(prefers-reduced-motion: reduce)');

let guardada: PartidaGuardada;
let tablero: Tablero;
let recortes: Recortes;
let vista: Vista;

/** La pieza que se señaló al tomar, y dónde quedó el dedo dentro de ella. */
let tomada: { pieza: number; x: number; y: number } | null = null;
let arrastrando = false;
let dedo = { x: 0, y: 0 };
/** Una pieza que se toma en la orilla no empuja la vista hasta que el dedo se aleja de ahí. */
let empujeLibre = false;
/** Lugar del cursor del teclado en la mesa. */
let cursor = { x: 0, y: 0 };
let cursorVisible = false;
let sePudoGuardar = true;

const acomodos = new Map<number, { dx: number; dy: number; desde: number }>();
let brillo: { piezas: number[]; desde: number } | null = null;

// ---- Dibujo ----

let pedido = false;
function pedirDibujo() {
  if (pedido) return;
  pedido = true;
  requestAnimationFrame(dibujar);
}

function dibujar(ahora: number) {
  pedido = false;
  const dpr = lienzo.width / vista.pantalla.ancho;
  if (arrastrando && empujarOrilla()) pedirDibujo();

  const { mesa } = tablero.partida;
  const celda = CELDA * vista.escala * dpr;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#34433d';
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  ctx.fillStyle = '#41524b';
  ctx.fillRect(vista.x * dpr, vista.y * dpr, mesa.ancho * vista.escala * dpr, mesa.alto * vista.escala * dpr);

  const enPantalla = (pieza: number) => {
    const p = tablero.posicion(pieza);
    const a = acomodos.get(pieza);
    if (a) {
      const t = (ahora - a.desde) / ACOMODO_MS;
      if (t >= 1) acomodos.delete(pieza);
      else {
        const resto = (1 - Math.max(t, 0)) ** 3;
        p.x += a.dx * resto;
        p.y += a.dy * resto;
      }
    }
    const q = vista.aPantalla(p.x, p.y);
    return { x: q.x * dpr, y: q.y * dpr };
  };
  const seVe = (p: { x: number; y: number }) =>
    p.x > -2 * celda && p.y > -2 * celda && p.x < lienzo.width + celda && p.y < lienzo.height + celda;

  const mio = tablero.sostiene(YO);
  for (const g of delFondoAlFrente()) {
    if (g === mio) continue;
    for (const pieza of g.piezas) {
      const p = enPantalla(pieza);
      if (seVe(p)) recortes.dibujar(ctx, pieza, p.x, p.y, celda);
    }
  }
  if (mio) {
    const lugares = mio.piezas.map((pieza) => ({ pieza, ...enPantalla(pieza) })).filter(seVe);
    const alto = Math.max(celda * 0.06, 3 * dpr);
    ctx.globalAlpha = 0.5;
    for (const l of lugares) recortes.dibujar(ctx, l.pieza, l.x + alto, l.y + alto * 1.6, celda, 'sombra');
    ctx.globalAlpha = 1;
    for (const l of lugares) recortes.dibujar(ctx, l.pieza, l.x - alto * 0.5, l.y - alto, celda);
    if (!arrastrando) marcar(mio, dpr);
  }
  if (brillo) {
    const t = (ahora - brillo.desde) / BRILLO_MS;
    if (t >= 1) brillo = null;
    else {
      ctx.globalAlpha = 0.55 * (1 - Math.max(t, 0));
      for (const pieza of brillo.piezas) {
        const p = enPantalla(pieza);
        if (seVe(p)) recortes.dibujar(ctx, pieza, p.x, p.y, celda, 'brillo');
      }
      ctx.globalAlpha = 1;
    }
  }
  if (cursorVisible && !mio) dibujarCursor(dpr);
  if (acomodos.size > 0 || brillo) pedirDibujo();
}

/** Los grupos grandes van abajo, para que nunca tapen una pieza suelta. */
const delFondoAlFrente = (): Grupo[] => [...tablero.grupos.values()].sort((a, b) => b.piezas.length - a.piezas.length);

function cajaDe(g: Grupo) {
  const lugares = g.piezas.map((p) => tablero.posicion(p));
  const x = Math.min(...lugares.map((p) => p.x));
  const y = Math.min(...lugares.map((p) => p.y));
  return {
    x, y,
    ancho: Math.max(...lugares.map((p) => p.x)) + CELDA - x,
    alto: Math.max(...lugares.map((p) => p.y)) + CELDA - y,
  };
}

/** Marco de lo que se tomó con un toque o con el teclado: dice qué se va a poner. */
function marcar(g: Grupo, dpr: number) {
  const c = cajaDe(g);
  const aire = CELDA * 0.4;
  const p = vista.aPantalla(c.x - aire, c.y - aire);
  const [x, y] = [p.x * dpr, p.y * dpr];
  const [w, h] = [(c.ancho + 2 * aire) * vista.escala * dpr, (c.alto + 2 * aire) * vista.escala * dpr];
  for (const [color, grosor] of [['#1d2522', 6], ['#f0b429', 3]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = grosor * dpr;
    ctx.strokeRect(x, y, w, h);
  }
}

function dibujarCursor(dpr: number) {
  const p = vista.aPantalla(cursor.x, cursor.y);
  for (const [color, grosor] of [['#1d2522', 7], ['#f0b429', 3]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = grosor * dpr;
    ctx.beginPath();
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.moveTo((p.x + a * 5) * dpr, (p.y + b * 5) * dpr);
      ctx.lineTo((p.x + a * 18) * dpr, (p.y + b * 18) * dpr);
    }
    ctx.stroke();
  }
}

// ---- Tomar y soltar ----

/** La pieza bajo un punto de la mesa, la de más arriba. Si ninguna, la más cercana dentro del radio. */
function piezaEn(x: number, y: number, radio: number): number | null {
  const grupos = delFondoAlFrente().reverse();
  let cerca: number | null = null;
  let distancia = radio;
  for (const g of grupos) {
    for (const pieza of g.piezas) {
      const p = tablero.posicion(pieza);
      if (recortes.contiene(pieza, x - p.x, y - p.y)) return pieza;
      const d = Math.hypot(Math.max(p.x - x, 0, x - p.x - CELDA), Math.max(p.y - y, 0, y - p.y - CELDA));
      if (d < distancia) {
        distancia = d;
        cerca = pieza;
      }
    }
  }
  return cerca;
}

const piezaEnPantalla = (px: number, py: number) => {
  const p = vista.aMesa(px, py);
  return piezaEn(p.x, p.y, 14 / vista.escala);
};

function tomar(pieza: number, x: number, y: number): boolean {
  if (tablero.completo || !tablero.tomar(YO, pieza)) return false;
  const p = tablero.posicion(pieza);
  tomada = { pieza, x: x - p.x, y: y - p.y };
  for (const q of tablero.sostiene(YO)!.piezas) acomodos.delete(q);
  actualizarMensaje();
  pedirDibujo();
  return true;
}

/** Lleva lo tomado a que el punto que se señaló quede en (x, y) de la mesa. */
function llevar(x: number, y: number) {
  const g = tablero.sostiene(YO);
  if (!g || !tomada) return;
  const p = tablero.posicion(tomada.pieza);
  tablero.mover(YO, g.dx + x - tomada.x - p.x, g.dy + y - tomada.y - p.y);
  pedirDibujo();
}

/** Hace algo que cambia piezas de lugar de golpe, y las desliza de donde estaban a donde quedaron. */
function deslizando<T>(piezas: number[], cambio: () => T): T {
  const antes = piezas.map((p) => tablero.posicion(p));
  const resultado = cambio();
  if (!sinMovimiento.matches) {
    const desde = performance.now();
    piezas.forEach((p, i) => {
      const q = tablero.posicion(p);
      const [dx, dy] = [antes[i].x - q.x, antes[i].y - q.y];
      if (dx || dy) acomodos.set(p, { dx, dy, desde });
    });
  }
  return resultado;
}

function soltar() {
  const g = tablero.sostiene(YO);
  if (!g) return;
  const mias = [...g.piezas];
  const antes = tablero.uniones;
  deslizando(Array.from({ length: tablero.partida.celdas.length }, (_, i) => i), () => tablero.soltar(YO));
  tomada = null;
  arrastrando = false;
  const nuevas = tablero.uniones - antes;
  if (nuevas > 0) {
    brillo = { piezas: mias, desde: performance.now() };
    navigator.vibrate?.(12);
  }
  if (tablero.completo) terminar();
  else anunciar(nuevas > 0 ? `Encajó. ${textoAvance()}.` : 'Pieza en la mesa.');
  guardar();
  actualizarAvance();
  actualizarMensaje();
  pedirDibujo();
}

function regresar() {
  const g = tablero.sostiene(YO);
  if (!g) return;
  deslizando([...g.piezas], () => tablero.cancelar(YO));
  tomada = null;
  arrastrando = false;
  anunciar('La pieza regresó a su lugar.');
  actualizarMensaje();
  pedirDibujo();
}

function terminar() {
  anunciar(`Rompecabezas completo: ${tablero.partida.celdas.length} piezas.`);
  encuadrarImagen();
}

function encuadrarImagen() {
  const c = cajaDe([...tablero.grupos.values()][0]);
  vista.encuadrar(c.x - CELDA / 2, c.y - CELDA / 2, c.ancho + CELDA, c.alto + CELDA);
}

/** Cerca de la orilla de la pantalla, la vista avanza para poder llevar la pieza más lejos. */
function empujarOrilla(): boolean {
  if (!empujeLibre || !vista.empujar(dedo.x, dedo.y)) return false;
  const p = vista.aMesa(dedo.x, dedo.y);
  llevar(p.x, p.y);
  return true;
}

// ---- Textos ----

const textoAvance = () => `${tablero.uniones} de ${tablero.totalUniones} uniones`;

function actualizarAvance() {
  const barra = $<HTMLProgressElement>('barra');
  barra.max = tablero.totalUniones;
  barra.value = tablero.uniones;
  $('avance').textContent = textoAvance();
}

function actualizarMensaje() {
  const mio = tablero.sostiene(YO);
  const conToque = mio !== null && !arrastrando;
  const texto = tablero.completo ? 'Completo. Así era la imagen.'
    : conToque ? cursorVisible ? 'Llévala con las flechas y suéltala con Enter' : 'Toca dónde ponerla'
    : !sePudoGuardar ? 'Este navegador no deja guardar tu avance'
    : tablero.uniones === 0 && !mio ? 'Arrastra una pieza hasta otra que encaje'
    : '';
  $('mensaje').textContent = texto;
  $('regresar').hidden = !conToque;
}

function anunciar(texto: string) {
  $('anuncio').textContent = texto;
}

function guardar() {
  sePudoGuardar = guardarPartida({ ...guardada, grupos: tablero.exportar() });
}

// ---- Controles ----

escucharGestos(lienzo, {
  queHay(x, y) {
    cursorVisible = false;
    const pieza = piezaEnPantalla(x, y);
    if (pieza === null || tablero.completo) return 'mesa';
    const g = tablero.grupoDePieza(pieza)!;
    const mio = tablero.sostiene(YO);
    if (mio && mio !== g) return 'mesa';
    const c = cajaDe(g);
    const { ancho, alto } = vista.pantalla;
    return c.ancho * vista.escala > ancho * 0.85 || c.alto * vista.escala > alto * 0.85 ? 'fijo' : 'arrastrable';
  },
  empezarArrastre(x, y) {
    const p = vista.aMesa(x, y);
    const pieza = piezaEnPantalla(x, y);
    if (pieza === null) return false;
    if (tablero.sostiene(YO)) {
      const q = tablero.posicion(pieza);
      tomada = { pieza, x: p.x - q.x, y: p.y - q.y };
    } else if (!tomar(pieza, p.x, p.y)) return false;
    arrastrando = true;
    dedo = { x, y };
    empujeLibre = false;
    actualizarMensaje();
    return true;
  },
  arrastrar(x, y) {
    dedo = { x, y };
    empujeLibre ||= !vista.enOrilla(x, y);
    const p = vista.aMesa(x, y);
    llevar(p.x, p.y);
  },
  terminarArrastre: soltar,
  cancelarArrastre: regresar,
  tocar(x, y) {
    cursorVisible = false;
    pedirDibujo();
    const p = vista.aMesa(x, y);
    const pieza = piezaEnPantalla(x, y);
    const mio = tablero.sostiene(YO);
    if (!mio) {
      if (pieza !== null && tomar(pieza, p.x, p.y)) anunciar('Pieza tomada.');
      return;
    }
    // Tocar lo que ya se tomó lo deja ahí mismo; tocar otro lado lo pone centrado en ese punto.
    if (pieza === null || tablero.grupoDePieza(pieza) !== mio) {
      deslizando([...mio.piezas], () => {
        tomada = { pieza: tomada!.pieza, x: CELDA / 2, y: CELDA / 2 };
        llevar(p.x, p.y);
      });
    }
    soltar();
  },
  moverVista(dx, dy) {
    vista.mover(dx, dy);
    pedirDibujo();
  },
  acercar(factor, x, y) {
    vista.acercar(factor, x, y);
    pedirDibujo();
  },
});

function moverCursor(dx: number, dy: number) {
  const mio = tablero.sostiene(YO);
  if (mio) {
    tablero.mover(YO, mio.dx + dx * CELDA * 0.25, mio.dy + dy * CELDA * 0.25);
    const p = tablero.posicion(tomada!.pieza);
    cursor = { x: p.x + CELDA / 2, y: p.y + CELDA / 2 };
  } else {
    const { ancho, alto } = tablero.partida.mesa;
    cursor = {
      x: Math.min(Math.max(cursor.x + dx * CELDA * 0.5, 0), ancho),
      y: Math.min(Math.max(cursor.y + dy * CELDA * 0.5, 0), alto),
    };
  }
  vista.mostrar(cursor.x, cursor.y);
}

function tomarOSoltar() {
  if (tablero.sostiene(YO)) return soltar();
  const pieza = piezaEn(cursor.x, cursor.y, CELDA * 0.5);
  if (pieza !== null && tomar(pieza, cursor.x, cursor.y)) anunciar('Pieza tomada. Muévela con las flechas y suéltala con Enter.');
  else anunciar('Aquí no hay ninguna pieza.');
}

/** Recorre los grupos de arriba abajo, empezando por los que siguen al cursor. */
function siguientePieza() {
  if (tablero.sostiene(YO)) return;
  const centros = [...tablero.grupos.values()]
    .map((g) => { const p = tablero.posicion(g.piezas[0]); return { x: p.x + CELDA / 2, y: p.y + CELDA / 2 }; })
    .sort((a, b) => a.y - b.y || a.x - b.x);
  cursor = centros.find((c) => c.y > cursor.y || (c.y === cursor.y && c.x > cursor.x)) ?? centros[0];
  vista.mostrar(cursor.x, cursor.y);
}

lienzo.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const paso = e.shiftKey ? 4 : 1;
  const teclas: Record<string, () => void> = {
    ArrowLeft: () => moverCursor(-paso, 0),
    ArrowRight: () => moverCursor(paso, 0),
    ArrowUp: () => moverCursor(0, -paso),
    ArrowDown: () => moverCursor(0, paso),
    Enter: tomarOSoltar,
    ' ': tomarOSoltar,
    Escape: regresar,
    n: siguientePieza,
    N: siguientePieza,
    '+': () => vista.acercar(1.3),
    '=': () => vista.acercar(1.3),
    '-': () => vista.acercar(1 / 1.3),
    0: () => vista.verTodo(),
  };
  const accion = teclas[e.key];
  if (!accion || arrastrando) return;
  e.preventDefault();
  cursorVisible = true;
  accion();
  pedirDibujo();
});
lienzo.addEventListener('focus', () => {
  cursorVisible = lienzo.matches(':focus-visible');
  if (vista) pedirDibujo();
});
lienzo.addEventListener('blur', () => {
  cursorVisible = false;
  if (vista) pedirDibujo();
});

const conVista = (cambio: () => void) => () => {
  cambio();
  pedirDibujo();
};
$('acercar').addEventListener('click', conVista(() => vista.acercar(1.5)));
$('alejar').addEventListener('click', conVista(() => vista.acercar(1 / 1.5)));
$('todo').addEventListener('click', conVista(() => vista.verTodo()));
$('regresar').addEventListener('click', () => {
  regresar();
  lienzo.focus();
});
$('abrir-ayuda').addEventListener('click', () => $<HTMLDialogElement>('ayuda').showModal());
$('abrir-nuevo').addEventListener('click', () => {
  if (tablero.completo) return empezarOtro();
  $('nuevo-texto').textContent = tablero.uniones === 0
    ? 'Cambian la imagen y las piezas.'
    : `Vas en ${textoAvance()}. Ese avance se borra.`;
  $<HTMLDialogElement>('nuevo').showModal();
});
$('nuevo').addEventListener('close', () => {
  const dialogo = $<HTMLDialogElement>('nuevo');
  if (dialogo.returnValue === 'si') empezarOtro();
  dialogo.returnValue = '';
});
$('reintentar').addEventListener('click', () => location.reload());

// ---- Arranque ----

const aHex = (b: Uint8Array) => Array.from(b, (n) => n.toString(16).padStart(2, '0')).join('');
const deHex = (h: string) => Uint8Array.from(h.match(/../g)!, (n) => parseInt(n, 16));

function partidaNueva(): PartidaGuardada {
  return {
    version: 1,
    semilla: aHex(crypto.getRandomValues(new Uint8Array(32))),
    vertical: lienzo.clientHeight >= lienzo.clientWidth,
  };
}

function preparar(p: PartidaGuardada) {
  const semilla = deHex(p.semilla);
  const partida = crearPartida(semilla, COLUMNAS, FILAS, p.vertical);
  let nuevo: Tablero;
  try {
    nuevo = new Tablero(partida, p.grupos);
  } catch (e) {
    console.warn('La partida guardada no se pudo abrir y empieza de cero', e);
    nuevo = new Tablero(partida);
  }
  const imagen = document.createElement('canvas');
  imagen.width = COLUMNAS * PIXELES_POR_CELDA;
  imagen.height = FILAS * PIXELES_POR_CELDA;
  pintarImagen(imagen.getContext('2d')!, imagen.width, imagen.height, semilla);
  const formas = generarPiezas(semilla, COLUMNAS, FILAS);
  recortes = new Recortes(partida.celdas.map((celda) => formas[celda]), imagen, PIXELES_POR_CELDA / CELDA);
  guardada = p;
  tablero = nuevo;
  tomada = null;
  arrastrando = false;
  acomodos.clear();
  brillo = null;
  vista = new Vista(partida.mesa, CELDA);
  cursor = { x: partida.mesa.ancho / 2, y: partida.mesa.alto / 2 };
  medir();
  vista.verTodo();
  if (tablero.completo) terminar();
  guardar();
  actualizarAvance();
  actualizarMensaje();
  pedirDibujo();
}

function medir() {
  // Más de 2 pixeles por punto no se nota en las piezas y cuesta más del doble de dibujar que 2.
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const [ancho, alto] = [Math.max(lienzo.clientWidth, 1), Math.max(lienzo.clientHeight, 1)];
  vista.pantalla = { ancho, alto };
  lienzo.width = Math.round(ancho * dpr);
  lienzo.height = Math.round(alto * dpr);
}

/** Sin una partida lista, los controles no tendrían sobre qué actuar. */
function permitirJugar(si: boolean) {
  lienzo.inert = !si;
  $('controles').inert = !si;
  $<HTMLButtonElement>('abrir-nuevo').disabled = !si;
}

function arrancar(cual: () => PartidaGuardada) {
  permitirJugar(false);
  $('cargando').hidden = false;
  $('falla').hidden = true;
  // Recortar ocupa el navegador un momento: antes se deja que aparezca el aviso.
  requestAnimationFrame(() => setTimeout(() => {
    try {
      preparar(cual());
      permitirJugar(true);
    } catch (e) {
      console.error(e);
      $('falla-texto').textContent = 'No se pudieron preparar las piezas en este navegador.';
      $('falla').hidden = false;
    }
    $('cargando').hidden = true;
  }));
}

const empezarOtro = () => arrancar(partidaNueva);

new ResizeObserver(() => {
  if (!vista) return;
  // Al girar el teléfono o aparecer la barra del navegador, se conserva lo que estaba al centro.
  const centro = vista.aMesa(vista.pantalla.ancho / 2, vista.pantalla.alto / 2);
  const completa = vista.completa;
  medir();
  if (completa) {
    if (tablero.completo) encuadrarImagen();
    else vista.verTodo();
    return pedirDibujo();
  }
  const p = vista.aPantalla(centro.x, centro.y);
  vista.mover(vista.pantalla.ancho / 2 - p.x, vista.pantalla.alto / 2 - p.y);
  pedirDibujo();
}).observe(lienzo);

arrancar(() => leerPartida() ?? partidaNueva());
