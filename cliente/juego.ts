// El juego: junta el tablero compartido, los recortes, la vista y los controles.

import { CELDA } from '../src/piezas.ts';
import type { DelTablero } from '../src/protocolo.ts';
import { Conexion } from './conexion.ts';
import { escucharGestos } from './gestos.ts';
import { Recortes } from './recortes.ts';
import { Replica, type GrupoVisto } from './replica.ts';
import { Vista } from './vista.ts';

/** Duración del acomodo al unir o regresar, y del brillo de la unión. */
const ACOMODO_MS = 160;
const BRILLO_MS = 450;
/** Lo que otra persona mueve llega en pocos pasos: se desliza más lento para que no brinque. */
const AJENO_MS = 400;
/** Cuánto se queda un aviso, como que otra persona ganó la pieza. */
const AVISO_MS = 5_000;

const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
const lienzo = $<HTMLCanvasElement>('mesa');
const ctx = lienzo.getContext('2d')!;
const sinMovimiento = matchMedia('(prefers-reduced-motion: reduce)');

const tablero = new Replica((m) => conexion.enviar(m), () => Date.now());
let recortes: Recortes;
let vista: Vista;
let lista = false;

/** Dónde quedó el dedo dentro de la pieza que se tomó. */
let agarre = { x: 0, y: 0 };
let arrastrando = false;
let dedo = { x: 0, y: 0 };
/** Una pieza que se toma en la orilla no empuja la vista hasta que el dedo se aleja de ahí. */
let empujeLibre = false;
/** Lugar del cursor del teclado en la mesa. */
let cursor = { x: 0, y: 0 };
let cursorVisible = false;
let aviso = '';
let quitarAviso: ReturnType<typeof setTimeout> | undefined;

/** Piezas que se están deslizando a su lugar: de dónde vienen y cuándo empezaron. */
const acomodos = new Map<number, { dx: number; dy: number; desde: number; dura: number }>();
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

  const { mesa } = tablero;
  const celda = CELDA * vista.escala * dpr;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#34433d';
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  ctx.fillStyle = '#41524b';
  ctx.fillRect(vista.x * dpr, vista.y * dpr, mesa.ancho * vista.escala * dpr, mesa.alto * vista.escala * dpr);

  const aLaVista = (g: GrupoVisto) => {
    const base = tablero.lugar(g);
    return g.piezas.map(([pieza, ox, oy]) => {
      const falta = porAcomodar(pieza, ahora);
      const q = vista.aPantalla(base.x + ox + falta.x, base.y + oy + falta.y);
      return { pieza, x: q.x * dpr, y: q.y * dpr };
    }).filter((p) => p.x > -2 * celda && p.y > -2 * celda && p.x < lienzo.width + celda && p.y < lienzo.height + celda);
  };

  const mio = tablero.enMano();
  const levantados: GrupoVisto[] = [];
  for (const g of delFondoAlFrente()) {
    if (g === mio) continue;
    if (g.d !== 0 && g.d !== tablero.yo) levantados.push(g);
    else for (const p of aLaVista(g)) recortes.dibujar(ctx, p.pieza, p.x, p.y, celda);
  }
  // Lo que alguien trae en la mano va encima y con sombra: así se ve que no se puede tomar.
  if (mio) levantados.push(mio);
  const alto = Math.max(celda * 0.06, 3 * dpr);
  for (const g of levantados) {
    const piezas = aLaVista(g);
    ctx.globalAlpha = 0.5;
    for (const p of piezas) recortes.dibujar(ctx, p.pieza, p.x + alto, p.y + alto * 1.6, celda, 'sombra');
    ctx.globalAlpha = 1;
    for (const p of piezas) recortes.dibujar(ctx, p.pieza, p.x - alto * 0.5, p.y - alto, celda);
  }
  if (mio && !arrastrando) marcar(mio, dpr);
  if (brillo) {
    const t = (ahora - brillo.desde) / BRILLO_MS;
    if (t >= 1) brillo = null;
    else {
      ctx.globalAlpha = 0.55 * (1 - Math.max(t, 0));
      const brillan = new Set(brillo.piezas);
      for (const g of new Set(brillo.piezas.map((p) => tablero.grupoDePieza(p)))) {
        for (const p of aLaVista(g)) if (brillan.has(p.pieza)) recortes.dibujar(ctx, p.pieza, p.x, p.y, celda, 'brillo');
      }
      ctx.globalAlpha = 1;
    }
  }
  if (cursorVisible && !mio) dibujarCursor(dpr);
  if (acomodos.size > 0 || brillo) pedirDibujo();
}

/** Lo que le falta a una pieza para llegar a su lugar. */
function porAcomodar(pieza: number, ahora: number): { x: number; y: number } {
  const a = acomodos.get(pieza);
  if (!a) return { x: 0, y: 0 };
  const t = (ahora - a.desde) / a.dura;
  if (t >= 1) {
    acomodos.delete(pieza);
    return { x: 0, y: 0 };
  }
  const resto = (1 - Math.max(t, 0)) ** 3;
  return { x: a.dx * resto, y: a.dy * resto };
}

/** Los grupos grandes van abajo, para que nunca tapen una pieza suelta. */
const delFondoAlFrente = (): GrupoVisto[] => [...tablero.grupos.values()].sort((a, b) => b.piezas.length - a.piezas.length);

function cajaDe(g: GrupoVisto) {
  const base = tablero.lugar(g);
  const [xs, ys] = [g.piezas.map(([, x]) => x), g.piezas.map(([, , y]) => y)];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x: base.x + x, y: base.y + y, ancho: Math.max(...xs) + CELDA - x, alto: Math.max(...ys) + CELDA - y };
}

/** Marco de lo que se tomó con un toque o con el teclado: dice qué se va a poner. */
function marcar(g: GrupoVisto, dpr: number) {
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
    const base = tablero.lugar(g);
    for (const [pieza, ox, oy] of g.piezas) {
      const [dx, dy] = [x - base.x - ox, y - base.y - oy];
      if (recortes.contiene(pieza, dx, dy)) return pieza;
      const d = Math.hypot(Math.max(-dx, 0, dx - CELDA), Math.max(-dy, 0, dy - CELDA));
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

const deOtraPersona = (pieza: number) => {
  const { d } = tablero.grupoDePieza(pieza);
  return d !== 0 && d !== tablero.yo;
};

function tomar(pieza: number, x: number, y: number): boolean {
  if (!conexion.lista) return false;
  if (deOtraPersona(pieza)) {
    avisar('Otra persona tiene esa pieza');
    return false;
  }
  if (!tablero.tomar(pieza)) return false;
  avisar('');
  const p = tablero.posicion(pieza);
  agarre = { x: x - p.x, y: y - p.y };
  for (const [q] of tablero.enMano()!.piezas) acomodos.delete(q);
  actualizarMensaje();
  pedirDibujo();
  return true;
}

/** Lleva lo tomado a que el punto que se señaló quede en (x, y) de la mesa. */
function llevar(x: number, y: number) {
  tablero.llevar(x - agarre.x, y - agarre.y);
  pedirDibujo();
}

/** Hace algo que cambia grupos de lugar de golpe, y desliza sus piezas de donde se veían a donde quedaron. */
function deslizando<T>(grupos: Iterable<GrupoVisto>, dura: number, cambio: () => T): T {
  const ahora = performance.now();
  const antes = new Map<number, { x: number; y: number }>();
  for (const g of grupos) {
    const base = tablero.lugar(g);
    for (const [p, ox, oy] of g.piezas) {
      const falta = porAcomodar(p, ahora);
      antes.set(p, { x: base.x + ox + falta.x, y: base.y + oy + falta.y });
    }
  }
  const resultado = cambio();
  if (sinMovimiento.matches) return resultado;
  for (const g of new Set([...antes.keys()].map((p) => tablero.grupoDePieza(p)))) {
    const base = tablero.lugar(g);
    for (const [p, ox, oy] of g.piezas) {
      const a = antes.get(p);
      if (!a) continue;
      const [dx, dy] = [a.x - base.x - ox, a.y - base.y - oy];
      if (dx || dy) acomodos.set(p, { dx, dy, desde: ahora, dura });
      else acomodos.delete(p);
    }
  }
  return resultado;
}

/** Suelta lo que se trae. Si encaja lo dice el tablero, un momento después. */
function soltar() {
  if (!tablero.enMano()) return;
  tablero.soltar();
  arrastrando = false;
  anunciar('Pieza en la mesa.');
  actualizarMensaje();
  pedirDibujo();
}

function regresar() {
  const mio = tablero.enMano();
  if (!mio) return;
  deslizando([mio], ACOMODO_MS, () => tablero.cancelar());
  arrastrando = false;
  anunciar('La pieza regresó a su lugar.');
  actualizarMensaje();
  pedirDibujo();
}

// ---- Lo que dice el tablero ----

function recibir(m: DelTablero) {
  if (m.t === 'estado') return entrar(m);
  // Mientras se cargan los recortes no hay nada que mostrar, pero la copia no se puede atrasar.
  if (!lista) {
    tablero.recibir(m);
    return;
  }
  const antes = tablero.uniones;
  const ajeno = 'd' in m && m.d !== tablero.yo;
  const suceso = deslizando(afectados(m), m.t === 'mueve' || ajeno ? AJENO_MS : ACOMODO_MS, () => tablero.recibir(m));
  if (suceso?.t === 'union') {
    brillo = { piezas: suceso.piezas, desde: performance.now() };
    if (tablero.completo) terminar();
    else if (suceso.mia) {
      navigator.vibrate?.(12);
      anunciar(`Encajó. ${textoAvance()}.`);
    }
  } else if (suceso) {
    // La noticia puede ser de una pieza anterior a la que se trae ahora.
    if (!tablero.enMano()) arrastrando = false;
    avisar(suceso.t === 'ganada' ? 'Otra persona la tomó primero' : 'La pieza regresó porque pasó mucho tiempo');
  }
  if (tablero.uniones !== antes || m.t === 'personas') actualizarAvance();
  actualizarMensaje();
  pedirDibujo();
}

/** Los grupos que un mensaje puede cambiar de lugar. */
function afectados(m: DelTablero): GrupoVisto[] {
  if (m.t === 'no') return [...tablero.grupos.values()];
  if (m.t === 'une') return [m.g, ...m.otros].map((g) => tablero.grupos.get(g)!).filter(Boolean);
  if (m.t === 'mueve' || m.t === 'suelta') return [tablero.grupos.get(m.g)!].filter(Boolean);
  return [];
}

function terminar() {
  anunciar(`Rompecabezas completo: ${tablero.piezas} piezas.`);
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
  $('personas').textContent = tablero.personas === 1 ? 'Solo tú' : `${tablero.personas} personas`;
}

function actualizarMensaje() {
  const conToque = tablero.enMano() !== null && !arrastrando;
  $('mensaje').textContent = !conexion.lista ? 'Sin conexión. Volviendo a entrar…'
    : tablero.completo ? 'Completo. Así era la imagen.'
    : aviso ? aviso
    : conToque ? (cursorVisible ? 'Llévala con las flechas y suéltala con Enter' : 'Toca dónde ponerla')
    : tablero.uniones === 0 && !arrastrando ? 'Arrastra una pieza hasta otra que encaje'
    : '';
  $('regresar').hidden = !conToque;
}

/** Muestra un aviso por un momento; vacío lo quita. */
function avisar(texto: string) {
  aviso = texto;
  clearTimeout(quitarAviso);
  if (texto) {
    anunciar(`${texto}.`);
    quitarAviso = setTimeout(() => avisar(''), AVISO_MS);
  }
  actualizarMensaje();
}

function anunciar(texto: string) {
  $('anuncio').textContent = texto;
}

// ---- Controles ----

escucharGestos(lienzo, {
  queHay(x, y) {
    cursorVisible = false;
    const pieza = piezaEnPantalla(x, y);
    if (pieza === null || tablero.completo || !conexion.lista) return 'mesa';
    const g = tablero.grupoDePieza(pieza);
    const mio = tablero.enMano();
    if (mio && mio !== g) return 'mesa';
    const c = cajaDe(g);
    const { ancho, alto } = vista.pantalla;
    return c.ancho * vista.escala > ancho * 0.85 || c.alto * vista.escala > alto * 0.85 ? 'fijo' : 'arrastrable';
  },
  empezarArrastre(x, y) {
    const p = vista.aMesa(x, y);
    const pieza = piezaEnPantalla(x, y);
    if (pieza === null) return false;
    if (tablero.enMano()) {
      const q = tablero.posicion(tablero.tomada!);
      agarre = { x: p.x - q.x, y: p.y - q.y };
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
    const mio = tablero.enMano();
    if (!mio) {
      if (pieza !== null && tomar(pieza, p.x, p.y)) anunciar('Pieza tomada.');
      return;
    }
    // Tocar lo que ya se tomó lo deja ahí mismo; tocar otro lado lo pone centrado en ese punto.
    if (pieza === null || tablero.grupoDePieza(pieza) !== mio) {
      deslizando([mio], ACOMODO_MS, () => {
        agarre = { x: CELDA / 2, y: CELDA / 2 };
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
  const mio = tablero.enMano();
  if (mio) {
    const q = tablero.posicion(tablero.tomada!);
    tablero.llevar(q.x + dx * CELDA * 0.25, q.y + dy * CELDA * 0.25);
    const p = tablero.posicion(tablero.tomada!);
    cursor = { x: p.x + CELDA / 2, y: p.y + CELDA / 2 };
  } else {
    const { ancho, alto } = tablero.mesa;
    cursor = {
      x: Math.min(Math.max(cursor.x + dx * CELDA * 0.5, 0), ancho),
      y: Math.min(Math.max(cursor.y + dy * CELDA * 0.5, 0), alto),
    };
  }
  vista.mostrar(cursor.x, cursor.y);
}

function tomarOSoltar() {
  if (tablero.enMano()) return soltar();
  const pieza = piezaEn(cursor.x, cursor.y, CELDA * 0.5);
  if (pieza === null) anunciar('Aquí no hay ninguna pieza.');
  else if (tomar(pieza, cursor.x, cursor.y)) anunciar('Pieza tomada. Muévela con las flechas y suéltala con Enter.');
}

/** Recorre los grupos de arriba abajo, empezando por los que siguen al cursor. */
function siguientePieza() {
  if (tablero.enMano()) return;
  const centros = [...tablero.grupos.values()]
    .map((g) => { const p = tablero.lugar(g); return { x: p.x + CELDA / 2, y: p.y + CELDA / 2 }; })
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
$('reintentar').addEventListener('click', () => location.reload());

// ---- Entrada ----

async function entrar(m: Extract<DelTablero, { t: 'estado' }>) {
  // Otra partida trae otras piezas: se empieza la página de nuevo.
  if (tablero.partida && tablero.partida !== m.partida) return location.reload();
  const primera = tablero.partida === '';
  tablero.recibir(m);
  if (primera) {
    try {
      const lamina = new Image();
      lamina.src = `generado/piezas/${m.partida}.webp`;
      await lamina.decode();
      recortes = new Recortes(lamina, tablero.piezas);
    } catch (e) {
      console.error(e);
      $('cargando').hidden = true;
      $('falla-texto').textContent = 'No se pudieron cargar las piezas.';
      $('falla').hidden = false;
      return;
    }
    vista = new Vista(tablero.mesa, CELDA);
    cursor = { x: tablero.mesa.ancho / 2, y: tablero.mesa.alto / 2 };
    medir();
    vista.verTodo();
    lista = true;
    permitirJugar(true);
    $('cargando').hidden = true;
  }
  if (!lista) return;
  if (primera && tablero.completo) terminar();
  acomodos.clear();
  brillo = null;
  actualizarAvance();
  actualizarMensaje();
  pedirDibujo();
}

function cortarse() {
  const traia = tablero.enMano() !== null;
  tablero.desconectar();
  arrastrando = false;
  if (!lista) {
    $('cargando').textContent = 'No se pudo entrar. Intentando otra vez…';
    return;
  }
  anunciar(traia ? 'Se perdió la conexión y la pieza regresó a su lugar.' : 'Se perdió la conexión.');
  actualizarMensaje();
  pedirDibujo();
}

/** Sin el tablero cargado, los controles no tendrían sobre qué actuar. */
function permitirJugar(si: boolean) {
  lienzo.inert = !si;
  $('controles').inert = !si;
}

function medir() {
  // Más de 2 pixeles por punto no se nota en las piezas y cuesta más del doble de dibujar que 2.
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const [ancho, alto] = [Math.max(lienzo.clientWidth, 1), Math.max(lienzo.clientHeight, 1)];
  vista.pantalla = { ancho, alto };
  lienzo.width = Math.round(ancho * dpr);
  lienzo.height = Math.round(alto * dpr);
}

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

permitirJugar(false);
const conexion = new Conexion((m) => {
  try {
    recibir(m);
  } catch (e) {
    // La copia ya no coincide con el tablero: se pide completa.
    console.error(e);
    conexion.reiniciar();
  }
}, cortarse);
// Lo último que se movió también se avisa si el dedo se queda quieto.
setInterval(() => tablero.avisar(), 250);
