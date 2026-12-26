// Dibuja el vinilo con su color real usando solo degradados.
import { COLORES } from './discogs.js';

export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const hex = (n) => COLORES[n] || COLORES.Negro;

function azar(semilla) {
  let s = (Number(semilla) || 7) >>> 0 || 7;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function fondoDisco({ colores, patron }, semilla) {
  const c = colores.map(hex);
  const r = azar(semilla);
  const contraste = c[1] || (colores[0] === 'Blanco' || colores[0] === 'Crema' ? '#4a4a50' : '#f1eee6');
  if (patron === 'salpicado') {
    const base = c[0];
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
    return `${vetas.join(',')},${c[0]}`;
  }
  if (patron === 'mitades' && c.length > 1) {
    const paso = 100 / c.length;
    return `conic-gradient(from 200deg,${c.map((x, i) => `${x} ${i * paso}% ${(i + 1) * paso}%`).join(',')})`;
  }
  if (patron === 'translucido') return `radial-gradient(circle,${c[0]}8c 34%,${c[0]}b3 70%,${c[0]}f2)`;
  if (patron === 'brilla') return `radial-gradient(circle,#efffe9,${c[0]} 75%)`;
  return c[0];
}

export function disco(vinilo, semilla, portada) {
  const conFoto = vinilo.patron === 'foto' && portada;
  // La portada va como <img> para no meter direcciones externas dentro de un estilo.
  return `<span class="disco${conFoto ? ' foto' : ''}" style="background:${fondoDisco(vinilo, semilla)}">${conFoto ? imagen(portada) : ''}</span>`;
}

export const imagen = (url) => `<img src="${esc(url)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`;

export const funda = (d) => `<span class="funda"><span class="cubierta">Sin foto${d.portada ? imagen(d.portada) : ''}</span>${disco(d.vinilo, d.discogsId, d.portada)}</span>`;

export function anillos(discos) {
  const fuera = 198, dentro = 104;
  const lista = discos.slice(0, 30);
  const paso = Math.min(14, (fuera - dentro) / Math.max(lista.length, 1));
  let s = `<circle cx="200" cy="200" r="${fuera}" fill="#0f0f10" stroke="#3a3a3e"/>`;
  for (let r = dentro + 3; r < fuera; r += 4) s += `<circle cx="200" cy="200" r="${r}" fill="none" stroke="#242427"/>`;
  lista.forEach((d, i) => {
    const r = fuera - 3 - paso * (i + 0.5);
    const cs = d.vinilo.colores.map(hex);
    const largo = 2 * Math.PI * r;
    cs.forEach((c, k) => {
      const tono = c === COLORES.Negro ? '#2b2b30' : c;
      s += `<circle cx="200" cy="200" r="${r.toFixed(1)}" fill="none" stroke="${tono}" stroke-width="${(paso - 1.6).toFixed(1)}"${
        cs.length > 1 ? ` stroke-dasharray="${(largo / cs.length).toFixed(1)} ${(largo * (1 - 1 / cs.length)).toFixed(1)}" transform="rotate(${(360 / cs.length) * k + i * 47} 200 200)"` : ''}/>`;
    });
  });
  return `<svg viewBox="0 0 400 400" stroke-width="1">${s}</svg>`;
}
