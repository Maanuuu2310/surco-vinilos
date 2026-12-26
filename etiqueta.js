// Busca la foto real de la etiqueta (la «galleta») de cada vinilo y calcula dónde está dentro de la foto.
// MusicBrainz enlaza con las fichas de Discogs y Cover Art Archive señala qué fotos son del disco.
const MB = 'https://musicbrainz.org/ws/2';

/* ---------- Localizar los círculos ---------- */
// px: { data (RGBA), width, height }. Devuelve { disco, etiqueta }, cada uno { x, y, r } en píxeles o null.
export function circulos({ data, width: w, height: h }) {
  const lado = Math.min(w, h), N = 72;
  const seno = Array.from({ length: N }, (_, i) => Math.sin((i * 2 * Math.PI) / N));
  const coseno = Array.from({ length: N }, (_, i) => Math.cos((i * 2 * Math.PI) / N));
  const en = (x, y) => (y < 0 || x < 0 || x >= w || y >= h ? -1 : ((y | 0) * w + (x | 0)) * 4);
  const saltos = new Float32Array(N);
  // Cuánto se marca un borde circular: el salto de color que supera el 70 % de la circunferencia.
  const borde = (cx, cy, r) => {
    let n = 0;
    for (let i = 0; i < N; i++) {
      const a = en(cx + coseno[i] * (r - 2), cy + seno[i] * (r - 2)), b = en(cx + coseno[i] * (r + 2), cy + seno[i] * (r + 2));
      if (a < 0 || b < 0) continue;
      saltos[n++] = Math.abs(data[a] - data[b]) + Math.abs(data[a + 1] - data[b + 1]) + Math.abs(data[a + 2] - data[b + 2]);
    }
    if (n < N * 0.6) return 0;
    return saltos.slice(0, n).sort()[(n * 0.3) | 0];
  };
  const mejor = (cx, cy, margen, paso, rMin, rMax, pasoR) => {
    let m = { p: 0 };
    for (let y = cy - margen; y <= cy + margen; y += paso) for (let x = cx - margen; x <= cx + margen; x += paso)
      for (let r = rMin; r <= rMax; r += pasoR) { const p = borde(x, y, r); if (p > m.p) m = { x, y, r, p }; }
    return m;
  };
  const afinar = (m) => (m.p ? mejor(m.x, m.y, 2, 1, m.r - 2, m.r + 2, 0.5) : m);
  // Color medio y variación de una corona: el vinilo es uniforme, un dibujo no.
  const corona = (c, r1, r2) => {
    const s = [0, 0, 0], q = [0, 0, 0]; let n = 0;
    for (let k = 0; k < 6; k++) for (let i = 0; i < N; i++) {
      const r = r1 + ((r2 - r1) * k) / 5, p = en(c.x + coseno[i] * r, c.y + seno[i] * r);
      if (p < 0) continue;
      n++; for (let j = 0; j < 3; j++) { s[j] += data[p + j]; q[j] += data[p + j] ** 2; }
    }
    return n ? s.reduce((t, v, j) => t + Math.sqrt(Math.max(0, q[j] / n - (v / n) ** 2)), 0) : 999;
  };
  const c = { x: w / 2, y: h / 2 };
  const fuera = afinar(mejor(c.x, c.y, lado * 0.1, 3, lado * 0.36, lado * 0.5, 1.5));
  const hayFuera = fuera.p >= 140;
  // Foto del disco entero: la etiqueta mide un tercio del diámetro y a su alrededor el color es uniforme.
  const base = hayFuera ? fuera : { ...c, r: lado * 0.5 };
  const dentro = afinar(mejor(base.x, base.y, lado * (hayFuera ? 0.03 : 0.08), 2, base.r * (hayFuera ? 0.31 : 0.26), base.r * 0.37, 1));
  if (dentro.p >= 80 && corona(dentro, dentro.r * 1.12, dentro.r * 1.8) < 70) return { disco: hayFuera ? fuera : null, etiqueta: dentro };
  if (hayFuera) return { disco: null, etiqueta: fuera };
  // Etiqueta que casi llena la foto pero contrasta poco con el fondo.
  const suave = afinar(mejor(c.x, c.y, lado * 0.05, 2, lado * 0.44, lado * 0.49, 1));
  return { disco: null, etiqueta: suave.p >= 45 ? suave : null, dudosa: true };
}

/* ---------- Leer una foto ---------- */
// Necesita que el servidor de la foto permita leerla. Si no lo permite, devuelve null.
async function analizar(url) {
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous'; img.referrerPolicy = 'no-referrer'; img.src = url;
    await Promise.race([img.decode(), new Promise((_, no) => setTimeout(() => no(new Error('tarda demasiado')), 20000))]);
    const k = 200 / Math.max(img.naturalWidth, img.naturalHeight);
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(img.naturalWidth * k); lienzo.height = Math.round(img.naturalHeight * k);
    const ctx = lienzo.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, lienzo.width, lienzo.height);
    return { ...circulos(ctx.getImageData(0, 0, lienzo.width, lienzo.height)), w: lienzo.width, h: lienzo.height };
  } catch { return null; }
}
// Se guarda en proporciones para poder recortar con cualquier tamaño: x, r sobre el ancho; y sobre el alto; a = ancho / alto.
const recorte = (url, c, w, h, extra) => ({ url, x: c.x / w, y: c.y / h, r: (c.r * 0.985) / w, a: w / h, ...extra });

async function primera(fotos, conImagen, extra) {
  for (const f of fotos) {
    const m = await analizar(f.ver);
    if (!m?.etiqueta || (m.dudosa && !f.segura)) continue;
    // En un vinilo con imagen impresa interesa el disco entero; en los demás, solo la etiqueta.
    if (conImagen && !m.disco) return recorte(f.grande, m.etiqueta, m.w, m.h, { entera: true, ...extra });
    if (!conImagen) return recorte(m.disco || m.etiqueta.r < m.w * 0.3 ? f.grande : f.ver, m.etiqueta, m.w, m.h, extra);
  }
  return null;
}

/* ---------- MusicBrainz ---------- */
let cola = Promise.resolve();
// MusicBrainz pide como mucho una consulta por segundo.
function mb(ruta, parametros) {
  const turno = cola.then(async () => {
    const url = `${MB}${ruta}?${new URLSearchParams({ ...parametros, fmt: 'json' })}`;
    for (let i = 0; ; i++) {
      const r = await fetch(url);
      if (r.status === 503 && i < 5) { await espera(1500 * (i + 1)); continue; }
      if (r.status === 404) return {};
      if (!r.ok) throw new Error(`MusicBrainz ${r.status}`);
      return r.json();
    }
  });
  cola = turno.catch(() => {}).then(() => espera(1100));
  return turno;
}
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const llano = (t) => String(t ?? '').normalize('NFD').replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();
const frase = (t) => `"${String(t).replace(/["\\]/g, ' ')}"`;

async function fotosDeDisco(id) {
  const r = await fetch(`https://coverartarchive.org/release/${id}`);
  if (r.status === 404) return [];
  if (!r.ok) throw new Error(`Cover Art Archive ${r.status}`);
  return ((await r.json()).images || []).filter((i) => i.types?.includes('Medium')).map((i) => {
    const t = i.thumbnails || {}, https = (u) => String(u || '').replace(/^http:/, 'https:');
    return { ver: https(t[500] || t.large), grande: https(t[1200] || t[500] || t.large), segura: i.types.length === 1 };
  }).filter((f) => f.ver.startsWith('https://coverartarchive.org/'));
}

// Devuelve el recorte de la etiqueta, null si no hay ninguna, o lanza un error si no se ha podido consultar.
export async function buscarEtiqueta(d) {
  const conImagen = d.vinilo.patron === 'foto';
  const enlace = await mb('/url', { resource: `https://www.discogs.com/release/${d.discogsId}`, inc: 'release-rels' });
  const exactas = (enlace.relations || []).map((r) => r.release?.id).filter(Boolean).slice(0, 3);
  for (const id of exactas) {
    const e = await primera(await fotosDeDisco(id), conImagen, {});
    if (e) return e;
  }
  const propias = await primera((d.fotos || []).slice(1, 9).map((u) => ({ ver: u, grande: u })), conImagen, {});
  if (propias) return propias;
  // Con imagen impresa, la de otra edición no vale.
  if (conImagen) return null;
  const varios = /^(various|varios)/i.test(d.artista);
  const { releases = [] } = await mb('/release', { limit: 60, query: `release:${frase(d.titulo)}${varios ? '' : ` AND artist:${frase(d.artista)}`}` });
  const otras = releases.filter((r) => !exactas.includes(r.id) && llano(r.title) === llano(d.titulo) && r.media?.some((m) => /vinyl/i.test(m.format || '')))
    .sort((a, b) => cerca(b, d) - cerca(a, d)).slice(0, 8);
  const listas = await Promise.all(otras.map((r) => fotosDeDisco(r.id).catch(() => [])));
  for (const [i, fotos] of listas.entries()) {
    const e = await primera(fotos, false, cerca(otras[i], d) >= 4 ? {} : { otra: true });
    if (e) return e;
  }
  return null;
}
const cerca = (r, d) => (r.barcode && d.codigo && String(r.barcode).replace(/^0/, '') === d.codigo.replace(/^0/, '') ? 4 : 0) + (String(r.date || '').slice(0, 4) === String(d.anio) ? 1 : 0);
