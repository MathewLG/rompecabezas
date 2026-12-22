// Imagen de prueba, dibujada a partir de la semilla. Se quita cuando haya una imagen elegida.
// Un paisaje con textura en todas partes: una zona lisa sería imposible de armar.

import { crearAzar, type Azar } from '../src/azar.ts';

const PALETAS = [
  { cielo: ['#f6c667', '#f2a65a', '#ec8b5e', '#d96c5f'], sol: '#fff1c9', cerros: ['#a8577e', '#7d4a86', '#4f4a85', '#2f4a72', '#1d3b53'], agua: ['#2c6e8f', '#5fa3b5'], detalle: '#ffe3a3' },
  { cielo: ['#bfe3e0', '#94cfd6', '#6fb4cb', '#4d95ba'], sol: '#fff6d6', cerros: ['#8fb58a', '#5f9a72', '#3d7d62', '#d2894b', '#8c4a35'], agua: ['#1f5f7a', '#4c9aa8'], detalle: '#fbe7b2' },
  { cielo: ['#27315f', '#3a4480', '#5a569b', '#8a6bae'], sol: '#fdf0d0', cerros: ['#c9698f', '#a34f7c', '#70406f', '#3f3560', '#262947'], agua: ['#1c2b52', '#5b6fb0'], detalle: '#f5c76b' },
];

type Ctx = CanvasRenderingContext2D;

export function pintarImagen(ctx: Ctx, ancho: number, alto: number, semilla: Uint8Array) {
  const azar = crearAzar(semilla, 2 ** 32 - 1);
  const entre = (a: number, b: number) => a + (b - a) * azar.decimal();
  const paleta = PALETAS[azar.entero(PALETAS.length)];
  const u = Math.min(ancho, alto) / 100;

  cielo(ctx, ancho, alto, u, paleta, entre);
  const horizonte = alto * 0.8;
  paleta.cerros.forEach((color, i) => {
    const base = alto * (0.4 + i * 0.09);
    cerro(ctx, ancho, horizonte + u * 2, base, u, color, paleta.detalle, i, azar);
  });
  agua(ctx, ancho, alto, horizonte, u, paleta, entre);
}

function cielo(ctx: Ctx, ancho: number, alto: number, u: number, paleta: (typeof PALETAS)[number], entre: (a: number, b: number) => number) {
  const [x, y] = [ancho * entre(0.25, 0.75), alto * entre(0.16, 0.28)];
  const anillo = u * 6;
  for (let i = Math.ceil(Math.hypot(ancho, alto) / anillo); i >= 0; i--) {
    ctx.fillStyle = i < 2 ? paleta.sol : paleta.cielo[Math.min(Math.floor(i / 4), 3)];
    ctx.beginPath();
    ctx.arc(x, y, anillo * i + u * 2, 0, Math.PI * 2);
    ctx.fill();
    if (i < 2) continue;
    ctx.strokeStyle = i % 2 ? paleta.sol : paleta.cerros[1];
    ctx.lineWidth = u * (i % 2 ? 0.5 : 0.35);
    ctx.setLineDash([u * (1 + (i % 4)), u * (1.5 + (i % 3))]);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (let n = 0; n < 7; n++) {
    const [cx, cy, largo] = [ancho * ((n + entre(0, 0.8)) / 7), alto * entre(0.04, 0.42), u * entre(9, 17)];
    ctx.fillStyle = paleta.sol;
    ctx.beginPath();
    ctx.ellipse(cx, cy, largo, u * 1.8, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - largo * 0.25, cy - u * 1.6, largo * 0.4, u * 2.2, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + largo * 0.3, cy - u * 1.2, largo * 0.35, u * 1.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = paleta.cielo[3];
    ctx.lineWidth = u * 0.4;
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(cx - largo * (0.7 - Math.abs(k) * 0.2), cy + k * u * 0.8);
      ctx.lineTo(cx + largo * (0.6 - Math.abs(k) * 0.3), cy + k * u * 0.8);
      ctx.stroke();
    }
  }
}

function cerro(ctx: Ctx, ancho: number, fondo: number, base: number, u: number, color: string, detalle: string, i: number, azar: Azar) {
  const [f1, f2, a1, a2] = [1 + azar.decimal() * 2, 4 + azar.decimal() * 4, azar.decimal() * 7, azar.decimal() * 7];
  const cima = (x: number) => base + u * (9 - i) * Math.sin((x / ancho) * Math.PI * 2 * f1 + a1) * 0.8 + u * 2.4 * Math.sin((x / ancho) * Math.PI * 2 * f2 + a2);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, fondo);
  for (let x = 0; x <= ancho; x += u) ctx.lineTo(x, cima(x));
  ctx.lineTo(ancho, fondo);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.clip();

  ctx.globalAlpha = 0.45;
  ctx.strokeStyle = detalle;
  ctx.fillStyle = detalle;
  ctx.lineWidth = u * 0.4;
  if (i % 3 === 0) {
    for (let d = 1; d < 14; d++) {
      ctx.beginPath();
      for (let x = 0; x <= ancho; x += u) ctx.lineTo(x, cima(x) + d * d * u * 0.35 + d * u);
      ctx.stroke();
    }
  } else if (i % 3 === 1) {
    for (let x = -ancho * 0.2; x < ancho * 1.2; x += u * 3.2) {
      ctx.beginPath();
      ctx.moveTo(x, cima(x));
      ctx.lineTo(x + u * 14, cima(x) + u * 34);
      ctx.stroke();
    }
  } else {
    for (let y = 0; y < 14; y++) {
      for (let x = (y % 2) * u * 1.6; x < ancho; x += u * 3.2) {
        ctx.beginPath();
        ctx.arc(x, cima(x) + u * (2 + y * 2.6), u * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();

  for (let n = 0; n < 5 + i; n++) {
    const x = ancho * ((n + azar.decimal()) / (5 + i));
    const y = cima(x) + u * 0.6;
    const t = u * (1.6 + i * 0.35) * (0.8 + azar.decimal() * 0.5);
    if (azar.entero(3) === 0) casa(ctx, x, y, t, detalle, color);
    else arbol(ctx, x, y, t, color, detalle);
  }
}

function casa(ctx: Ctx, x: number, y: number, t: number, muro: string, techo: string) {
  ctx.fillStyle = muro;
  ctx.fillRect(x - t, y - t * 1.5, t * 2, t * 1.8);
  ctx.fillStyle = techo;
  ctx.strokeStyle = muro;
  ctx.lineWidth = t * 0.15;
  ctx.beginPath();
  ctx.moveTo(x - t * 1.3, y - t * 1.4);
  ctx.lineTo(x, y - t * 2.5);
  ctx.lineTo(x + t * 1.3, y - t * 1.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(x - t * 0.3, y - t * 0.8, t * 0.6, t * 1.1);
}

function arbol(ctx: Ctx, x: number, y: number, t: number, copa: string, linea: string) {
  ctx.fillStyle = copa;
  ctx.strokeStyle = linea;
  ctx.lineWidth = t * 0.14;
  for (let k = 0; k < 3; k++) {
    const [b, w] = [y - k * t * 0.9, t * (1.1 - k * 0.25)];
    ctx.beginPath();
    ctx.moveTo(x - w, b);
    ctx.lineTo(x, b - t * 1.5);
    ctx.lineTo(x + w, b);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function agua(ctx: Ctx, ancho: number, alto: number, y0: number, u: number, paleta: (typeof PALETAS)[number], entre: (a: number, b: number) => number) {
  ctx.fillStyle = paleta.agua[0];
  ctx.fillRect(0, y0, ancho, alto - y0);
  for (let k = 0; y0 + k * u * 1.9 < alto + u * 2; k++) {
    const y = y0 + k * u * 1.9;
    const [fase, paso] = [entre(0, 9), u * entre(3, 6)];
    ctx.strokeStyle = k % 3 === 2 ? paleta.sol : paleta.agua[1];
    ctx.lineWidth = u * (0.4 + k * 0.05);
    ctx.setLineDash([u * entre(4, 14), u * entre(2, 6)]);
    ctx.beginPath();
    for (let x = 0; x <= ancho; x += u) ctx.lineTo(x, y + Math.sin(x / paso + fase) * u * 0.6);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (let n = 0; n < 3; n++) {
    const [x, y, t] = [ancho * ((n + entre(0.2, 0.8)) / 3), y0 + u * entre(4, 13), u * entre(2.2, 3.4)];
    ctx.fillStyle = paleta.cerros[4];
    ctx.beginPath();
    ctx.moveTo(x - t * 1.8, y);
    ctx.lineTo(x + t * 1.8, y);
    ctx.lineTo(x + t, y + t * 0.8);
    ctx.lineTo(x - t, y + t * 0.8);
    ctx.fill();
    ctx.fillStyle = n % 2 ? paleta.detalle : paleta.sol;
    ctx.beginPath();
    ctx.moveTo(x - t * 0.1, y - t * 0.2);
    ctx.lineTo(x - t * 0.1, y - t * 3);
    ctx.lineTo(x + t * 1.5, y - t * 0.2);
    ctx.fill();
  }
}
