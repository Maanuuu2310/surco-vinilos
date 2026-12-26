// Dibuja un vinilo liso con su color real usando solo degradados. Los translúcidos dejan ver lo que hay detrás.
import { COLORES } from './discogs.js';

export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const hex = (n) => COLORES[n] || COLORES.Negro;

function azar(semilla) {
  let s = (Number(semilla) || 7) >>> 0 || 7;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// Color con la transparencia que le toca: el vinilo transparente casi no tiñe.
const velo = (nombre, claro) => hex(nombre) + (nombre === 'Transparente' ? '3d' : claro ? '80' : '');

export function fondoDisco({ colores, patron, claro }, semilla) {
  const c = colores.map(hex), v = colores.map((n) => velo(n, claro));
  const r = azar(semilla);
  const contraste = c[1] || (colores[0] === 'Blanco' || colores[0] === 'Crema' ? '#4a4a50' : '#f1eee6');
  if (patron === 'salpicado') {
    const base = v[0];
    const gotas = Array.from({ length: 34 }, (_, i) => {
      const a = r() * 6.283, d = 20 + r() * 32, t = 1 + r() * 4;
      const tono = c.length > 2 && i % 2 ? c[2] : contraste;
      return `radial-gradient(ellipse ${t.toFixed(1)}% ${(t * (0.5 + r())).toFixed(1)}% at ${(50 + d * Math.cos(a)).toFixed(1)}% ${(50 + d * Math.sin(a)).toFixed(1)}%,${tono} 85%,#0000)`;
    });
    return `${gotas.join(',')},${base}`;
  }
  if (patron === 'marmol') {
    const vetas = Array.from({ length: 9 }, (_, i) =>
      `radial-gradient(ellipse ${(12 + r() * 26).toFixed(0)}% ${(6 + r() * 14).toFixed(0)}% at ${(r() * 100).toFixed(0)}% ${(r() * 100).toFixed(0)}%,${(c.length > 2 && i % 2 ? c[2] : contraste)}b8,#0000)`);
    return `${vetas.join(',')},${v[0]}`;
  }
  if (patron === 'mitades' && c.length > 1) {
    const paso = 100 / c.length;
    return `conic-gradient(from 200deg,${v.map((x, i) => `${x} ${i * paso}% ${(i + 1) * paso}%`).join(',')})`;
  }
  // El borde concentra más color, como en un disco de verdad a contraluz.
  if (patron === 'translucido' || colores[0] === 'Transparente') {
    const [centro, medio, borde] = colores[0] === 'Transparente' ? ['2e', '42', '8c'] : ['66', '80', 'd0'];
    return `radial-gradient(circle closest-side,${c[0]}${centro} 36%,${c[0]}${medio} 88%,${c[0]}${borde})`;
  }
  if (patron === 'brilla') return `radial-gradient(circle,#efffe9,${c[0]} 75%)`;
  return c[0];
}

// Coloca la foto de forma que el círculo { x, y, r } llene su hueco redondo.
export function recorte(e, clase = 'galleta') {
  const ancho = 100 / (2 * e.r), alto = ancho / e.a;
  return `<span class="${clase}"><img src="${esc(e.url)}" alt="" decoding="async" referrerpolicy="no-referrer" style="width:${ancho.toFixed(2)}%;height:${alto.toFixed(2)}%;left:${(50 - e.x * ancho).toFixed(2)}%;top:${(50 - e.y * alto).toFixed(2)}%"></span>`;
}

// real: usa la foto de la etiqueta. En la lista basta con la portada, que ya está cargada.
export function disco(d, real) {
  const { vinilo, portada, etiqueta: e } = d, foto = vinilo.patron === 'foto';
  let dentro = '';
  if (foto) dentro = real && e?.entera ? recorte(e, 'galleta entera') : portada ? `<span class="galleta entera">${imagen(portada)}</span>` : '';
  else dentro = real && e && !e.entera ? `<span class="galleta">${portada ? imagen(portada) : ''}</span>${recorte(e)}` : `<span class="galleta">${portada ? imagen(portada) : ''}</span>`;
  // La portada va como <img> para no meter direcciones externas dentro de un estilo.
  return `<span class="disco${foto ? ' foto' : ''}"><span class="giro" style="background:${fondoDisco(vinilo, d.discogsId)}">${dentro}</span></span>`;
}

export const imagen = (url) => `<img src="${esc(url)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`;

// Un single se distingue por su etiqueta, que ocupa la mitad del disco.
const clase = (t) => (t <= 8 ? ' p7' : t < 12 ? ' p10' : '');
export const funda = (d, real) => `<span class="funda${clase(d.vinilo.tamano)}"><span class="cubierta">Sin foto${d.portada ? imagen(d.portada) : ''}</span>${disco(d, real)}</span>`;
