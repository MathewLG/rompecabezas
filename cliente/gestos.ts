// Traduce dedos, ratón y rueda a acciones. No sabe qué es una pieza: pregunta y avisa.

export interface Acciones {
  /** Qué hay en ese punto: algo que se puede arrastrar, algo que solo se toca, o la mesa. */
  queHay(x: number, y: number): 'arrastrable' | 'fijo' | 'mesa';
  /** Empieza a arrastrar lo que hay en el punto. false si no se pudo tomar. */
  empezarArrastre(x: number, y: number): boolean;
  arrastrar(x: number, y: number): void;
  terminarArrastre(): void;
  cancelarArrastre(): void;
  tocar(x: number, y: number): void;
  moverVista(dx: number, dy: number): void;
  acercar(factor: number, x: number, y: number): void;
}

type Modo = 'nada' | 'toque' | 'arrastre' | 'vista' | 'pellizco';

/** Cuánto puede moverse un toque antes de volverse arrastre, en pixeles. */
const HOLGURA = { touch: 8, pen: 5, mouse: 3 } as const;

export function escucharGestos(lienzo: HTMLElement, acciones: Acciones) {
  const dedos = new Map<number, { x: number; y: number }>();
  let modo: Modo = 'nada';
  let inicio = { x: 0, y: 0 };

  const punto = (e: PointerEvent | WheelEvent) => {
    const caja = lienzo.getBoundingClientRect();
    return { x: e.clientX - caja.left, y: e.clientY - caja.top };
  };
  const agarre = () => {
    const [a, b = a] = [...dedos.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, largo: Math.hypot(a.x - b.x, a.y - b.y) };
  };

  lienzo.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    lienzo.setPointerCapture(e.pointerId);
    dedos.set(e.pointerId, punto(e));
    if (dedos.size === 1) {
      modo = 'toque';
      inicio = punto(e);
      return;
    }
    // Un segundo dedo es para acercar: lo que se arrastraba regresa a su lugar.
    if (modo === 'arrastre') acciones.cancelarArrastre();
    modo = 'pellizco';
  });

  lienzo.addEventListener('pointermove', (e) => {
    if (!dedos.has(e.pointerId)) return;
    const antes = agarre();
    const p = punto(e);
    dedos.set(e.pointerId, p);

    if (modo === 'toque') {
      const holgura = HOLGURA[e.pointerType as keyof typeof HOLGURA] ?? HOLGURA.touch;
      if (Math.hypot(p.x - inicio.x, p.y - inicio.y) <= holgura) return;
      const toma = acciones.queHay(inicio.x, inicio.y) === 'arrastrable' && acciones.empezarArrastre(inicio.x, inicio.y);
      modo = toma ? 'arrastre' : 'vista';
      if (!toma) acciones.moverVista(p.x - inicio.x, p.y - inicio.y);
    } else if (modo === 'vista' || modo === 'pellizco') {
      const ahora = agarre();
      acciones.moverVista(ahora.x - antes.x, ahora.y - antes.y);
      if (antes.largo > 0 && ahora.largo > 0) acciones.acercar(ahora.largo / antes.largo, ahora.x, ahora.y);
    }
    if (modo === 'arrastre') acciones.arrastrar(p.x, p.y);
  });

  const levantar = (e: PointerEvent, cancelado: boolean) => {
    if (!dedos.delete(e.pointerId)) return;
    if (dedos.size > 0) {
      modo = 'vista';
      return;
    }
    const anterior = modo;
    modo = 'nada';
    if (anterior === 'arrastre') {
      if (cancelado) acciones.cancelarArrastre();
      else acciones.terminarArrastre();
    } else if (anterior === 'toque' && !cancelado) {
      acciones.tocar(inicio.x, inicio.y);
    }
  };
  lienzo.addEventListener('pointerup', (e) => levantar(e, false));
  lienzo.addEventListener('pointercancel', (e) => levantar(e, true));

  // Sin esto, después de un deslizamiento rápido Chrome se come el siguiente toque, aunque sea en un botón.
  lienzo.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });

  lienzo.addEventListener('wheel', (e) => {
    e.preventDefault();
    const p = punto(e);
    // Firefox mide la rueda en líneas.
    const delta = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
    acciones.acercar(Math.exp(-delta * 0.002), p.x, p.y);
  }, { passive: false });
}
