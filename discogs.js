// Todo lo que tiene que ver con Discogs: buscar, leer una ficha y entender el color del vinilo.
const API = 'https://api.discogs.com';

export class ErrorDiscogs extends Error {
  constructor(tipo, mensaje) { super(mensaje); this.tipo = tipo; }
}

async function pedir(ruta, parametros, clave) {
  const url = new URL(API + ruta);
  for (const [k, v] of Object.entries(parametros || {})) if (v) url.searchParams.set(k, v);
  let r;
  try {
    r = await fetch(url, { headers: { Authorization: `Discogs token=${clave}` } });
  } catch {
    // Con una clave no válida, Discogs responde sin permiso CORS y el navegador lo muestra como fallo de red.
    // Si sin clave sí contesta, hay conexión y lo que rechaza es la consulta.
    if (await fetch(API + '/').then(() => true, () => false)) {
      throw new ErrorDiscogs('clave', 'Discogs ha rechazado la consulta. Lo más probable es que la clave esté mal copiada: vuelve a pegarla en Ajustes. Si acabas de hacer muchas búsquedas seguidas, espera un minuto.');
    }
    throw new ErrorDiscogs('red', 'No hay conexión con Discogs. Revisa tu internet y vuelve a intentarlo.');
  }
  if (r.status === 401 || r.status === 403) throw new ErrorDiscogs('clave', 'Discogs no acepta tu clave. Vuelve a copiarla en Ajustes.');
  if (r.status === 429) throw new ErrorDiscogs('limite', 'Demasiadas consultas seguidas. Espera un minuto y vuelve a probar.');
  if (!r.ok) throw new ErrorDiscogs('otro', `Discogs ha respondido con un error (${r.status}). Prueba dentro de un rato.`);
  return r.json();
}

export const comprobarClave = (clave) => pedir('/oauth/identity', {}, clave);

const soloVinilo = { type: 'release', format: 'Vinyl', per_page: 50 };

// El mismo código puede estar guardado con o sin el cero inicial (UPC de EE. UU. / EAN europeo).
export function variantesCodigo(codigo) {
  const c = String(codigo).replace(/\D/g, '');
  if (c.length === 13 && c[0] === '0') return [c, c.slice(1)];
  if (c.length === 12) return [c, '0' + c];
  return [c];
}

export async function buscarPorCodigo(codigo, clave) {
  const listas = await Promise.all(variantesCodigo(codigo).map((barcode) => pedir('/database/search', { ...soloVinilo, barcode }, clave)));
  const porId = new Map(listas.flatMap((l) => l.results || []).map((r) => [r.id, r]));
  return [...porId.values()].map(resumirResultado);
}

export async function buscarPorTexto(texto, clave) {
  const limpio = texto.trim();
  if (/^[\d\s-]{8,}$/.test(limpio)) {
    const porCodigo = await buscarPorCodigo(limpio, clave);
    if (porCodigo.length) return porCodigo;
  }
  const { results = [] } = await pedir('/database/search', { ...soloVinilo, q: limpio }, clave);
  return results.map(resumirResultado);
}

const sinNumero = (s = '') => s.replace(/\s\(\d+\)/g, '').replace(/\*/g, '').trim();
const web = (u) => (typeof u === 'string' && u.startsWith('https://') && !u.includes('spacer.gif') ? u : '');

function resumirResultado(r) {
  const corte = (r.title || '').indexOf(' - ');
  return {
    discogsId: r.id,
    artista: sinNumero(corte > 0 ? r.title.slice(0, corte) : ''),
    titulo: corte > 0 ? r.title.slice(corte + 3) : r.title || 'Sin título',
    anio: r.year || '',
    pais: r.country || '',
    sello: r.label?.[0] || '',
    catno: r.catno || '',
    portada: web(r.cover_image) || web(r.thumb),
    vinilo: leerVinilo(r.formats || [{ name: 'Vinyl', descriptions: r.format || [] }]),
  };
}

export async function leerFicha(id, clave) {
  const f = await pedir(`/releases/${id}`, { curr_abbr: 'EUR' }, clave);
  const foto = f.images?.find((i) => i.type === 'primary') || f.images?.[0];
  const artista = (f.artists || [])
    .map((a, i, t) => sinNumero(a.anv || a.name) + (i < t.length - 1 ? (a.join === ',' || !a.join ? ', ' : ` ${a.join} `) : ''))
    .join('');
  return {
    discogsId: f.id,
    master: f.master_id || 0,
    titulo: f.title,
    artista,
    anio: f.year || '',
    pais: f.country || '',
    generos: f.genres || [],
    sello: sinNumero(f.labels?.[0]?.name),
    catno: f.labels?.[0]?.catno || '',
    portada: web(foto?.uri),
    precio: typeof f.lowest_price === 'number' ? f.lowest_price : null,
    copias: f.num_for_sale ?? null,
    visto: Date.now(),
    codigo: String(f.identifiers?.find((i) => i.type === 'Barcode')?.value || '').replace(/\D/g, ''),
    fotos: [foto, ...(f.images || []).filter((i) => i !== foto)].map((i) => web(i?.uri)).filter(Boolean).slice(0, 14),
    pistas: (f.tracklist || []).filter((p) => p.type_ === 'track').map((p) => ({ n: p.position, t: p.title, d: p.duration })),
    vinilo: leerVinilo(f.formats || []),
  };
}

// Las demás ediciones en vinilo del mismo disco, de la más parecida a la menos.
export async function otrasVersiones(d, clave) {
  let lista;
  if (d.master) {
    const { versions = [] } = await pedir(`/masters/${d.master}/versions`, { format: 'Vinyl', per_page: 100 }, clave);
    lista = versions.map((v) => ({ id: v.id, sello: v.label, anio: String(v.released || '').slice(0, 4), tamano: leerTamano(v.format || '') }));
  } else {
    // Discogs no ha agrupado este disco con sus versiones: se buscan por artista y título.
    const igual = (t) => String(t).normalize('NFD').replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();
    const { results = [] } = await pedir('/database/search', { ...soloVinilo, artist: d.artista, release_title: d.titulo }, clave);
    lista = results.map(resumirResultado).filter((r) => igual(r.titulo) === igual(d.titulo)).map((r) => ({ id: r.discogsId, sello: r.sello, anio: r.anio, tamano: r.vinilo.tamano }));
  }
  // La etiqueta de un single no es la del LP: primero las del mismo tamaño.
  const puntos = (v) => (v.tamano === d.vinilo.tamano ? 4 : 0) + (d.sello && String(v.sello || '').toLowerCase().includes(d.sello.toLowerCase()) ? 2 : 0) + (v.anio && String(v.anio) === String(d.anio) ? 1 : 0);
  return lista.filter((v) => v.id && v.id !== d.discogsId).sort((a, b) => puntos(b) - puntos(a)).map((v) => v.id);
}

/* ---------- Color del vinilo ---------- */
// Discogs lo guarda como texto libre en inglés ("Pink Translucent", "Clear w/ Red Splatter").
export const COLORES = {
  Negro: '#17171a', Blanco: '#f1eee6', Transparente: '#d5dfe2', Gris: '#85868c', Plata: '#c3c7cc',
  Rojo: '#cf2a2a', Granate: '#6d1526', Rosa: '#f0509c', Coral: '#ff7a66', Naranja: '#f07a1f',
  Ámbar: '#d98a1c', Amarillo: '#f4cf2e', Dorado: '#c9a144', Verde: '#2c9a55', Menta: '#9fdcc0',
  Turquesa: '#1fa9ad', Celeste: '#86c5ee', Azul: '#1f56c4', 'Azul marino': '#172a5c',
  Morado: '#6f38a8', Lila: '#bda2e2', Marrón: '#6e4527', Crema: '#e8dabb', Cobre: '#b3683a',
};

const PALABRAS = {
  Negro: 'black', Blanco: 'white|milky clear', Transparente: 'ultra clear|crystal clear|clear|crystal|transparent|translucent',
  Gris: 'grey|gray|smoke|smokey|smoky|charcoal', Plata: 'silver|platinum', Rojo: 'red|ruby|scarlet|crimson|cherry',
  Granate: 'burgundy|maroon|oxblood|wine|blood red|dark red', Rosa: 'pink|rose|magenta|fuchsia|hot pink|neon pink|baby pink',
  Coral: 'coral|salmon|peach', Naranja: 'orange|tangerine', Ámbar: 'amber|honey', Amarillo: 'yellow|lemon|canary',
  Dorado: 'gold|golden|champagne', Verde: 'green|emerald|olive|lime|coke bottle clear|coke bottle green|coke bottle|forest green',
  Menta: 'mint|mint green|sea ?foam|seafoam green', Turquesa: 'turquoise|teal|aqua|cyan|aquamarine',
  Celeste: 'light blue|baby blue|sky blue|powder blue|ice blue', Azul: 'blue|cobalt|sapphire|cobalt blue|royal blue',
  'Azul marino': 'navy|navy blue|dark blue|midnight blue', Morado: 'purple|violet|plum|grape', Lila: 'lilac|lavender|light purple',
  Marrón: 'brown|chocolate|tan', Crema: 'cream|creamy|bone|ivory|beige|sand|eggshell|natural', Cobre: 'copper|bronze|rust',
};
const DICCIONARIO = Object.entries(PALABRAS)
  .flatMap(([color, palabras]) => palabras.split('|').map((p) => [p, color]))
  .sort((a, b) => b[0].length - a[0].length);
const BUSCA_COLOR = new RegExp(`\\b(${DICCIONARIO.map(([p]) => p).join('|')})\\b`, 'gi');
const colorDe = (palabra) => DICCIONARIO.find(([p]) => new RegExp(`^(?:${p})$`, 'i').test(palabra))[1];

export const PATRONES = {
  liso: '', translucido: 'translúcido', salpicado: 'salpicado', marmol: 'marmolado',
  mitades: 'a mitades', foto: 'con imagen impresa', brilla: 'brilla en la oscuridad',
};

const EDICIONES = [
  [/limited/i, 'Edición limitada'], [/numbered/i, 'Numerada'], [/record store day|\brsd\b/i, 'Record Store Day'],
  [/deluxe/i, 'Deluxe'], [/special edition/i, 'Edición especial'], [/picture disc/i, 'Picture disc'],
  [/test pressing/i, 'Prueba de prensado'], [/promo/i, 'Promocional'], [/club edition/i, 'Edición de club'],
  [/box set/i, 'Caja'], [/exclusive/i, 'Exclusiva'], [/anniversary/i, 'Aniversario'],
];

export function nombreVinilo(colores, patron) {
  if (patron === 'foto') return 'Con imagen impresa';
  const nombres = colores.length > 1 ? colores.slice(0, -1).join(', ') + ' y ' + colores.at(-1) : colores[0] || 'Negro';
  const base = nombres[0] + nombres.slice(1).toLowerCase();
  const soloClaro = colores.length === 1 && colores[0] === 'Transparente' && patron === 'translucido';
  return PATRONES[patron] && !soloClaro ? `${base}, ${PATRONES[patron]}` : base;
}

// Pulgadas de un vinilo: 7 (single), 10 o 12. Si Discogs no lo dice, es un LP normal.
export function leerTamano(texto) {
  const medidas = [...String(texto).matchAll(/(\d+(?:\.\d+)?)\s?(?:"|″|”|''|-?inch\b)/gi)].map((m) => Number(m[1])).filter((n) => n >= 5 && n <= 16);
  return /\bLP\b/.test(texto) ? Math.max(12, ...medidas) : medidas.length ? Math.max(...medidas) : 12;
}

export function leerVinilo(formatos) {
  const vinilos = formatos.filter((f) => /vinyl|lathe|flexi|shellac/i.test(f.name || ''));
  const usados = vinilos.length ? vinilos : formatos;
  const descripciones = formatos.flatMap((f) => [f.name, ...(f.descriptions || [])]).filter(Boolean).join(' | ');
  // "White labels" o "Gold sleeve" hablan de la galleta o la funda, no del disco.
  const texto = usados.flatMap((f) => (f.text || '').split(/[,;]/))
    .filter((t) => !/label|sleeve|cover|jacket|\bobi\b|sticker|lettering|print|poster/i.test(t)).join(' , ');

  // En «Translucent Red Marble» no es un color más, sino cómo es el rojo.
  const tintes = texto.replace(/\b(?:translucent|transparent)\s+(?=(\w+))/gi, (t, sig) => (sig.match(BUSCA_COLOR) ? '' : t))
    .replace(/(\w+)\s+(?:translucent|transparent)\b/gi, (t, ant) => (ant.match(BUSCA_COLOR) ? ant : t));
  let colores = [...new Set((tintes.match(BUSCA_COLOR) || []).map(colorDe))];
  const traslucido = /transl|transpar|clear|see.?through|crystal/i.test(texto);
  const mezcla = /splatter|marble|swirl|smoke|galaxy|half|split|\bin\b|\bwith\b|w\/|\/|&|\+/i.test(texto);
  if (colores.length > 1 && !mezcla) colores = colores.filter((c) => c !== 'Transparente');

  let patron = 'liso';
  if (/picture disc/i.test(descripciones + texto)) patron = 'foto';
  else if (/splatter|speckle/i.test(texto)) patron = 'salpicado';
  else if (/marble|swirl|galaxy|cloud|nebula|smokey|smoky|tie.?dye/i.test(texto)) patron = 'marmol';
  else if (/glow/i.test(texto)) patron = 'brilla';
  else if (colores.length > 1) patron = 'mitades';
  else if (traslucido) patron = 'translucido';

  const seguro = colores.length > 0 || patron === 'foto';
  if (!colores.length) colores = [patron === 'brilla' ? 'Menta' : 'Negro'];
  colores = colores.slice(0, 3);
  // Con varios discos (un LP con un single de regalo) manda el mayor.
  const tamano = Math.max(...(usados.length ? usados : [{}]).map((f) => leerTamano([...(f.descriptions || []), f.text || ''].join(' | '))));
  // En una mezcla, «clear» suele ser solo uno de los colores; «translucent» se refiere al disco entero.
  const claro = colores.length > 0 && /transl|transpar|see.?through/i.test(texto);
  const ediciones = EDICIONES.filter(([re]) => re.test(descripciones + ' | ' + usados.map((f) => f.text || '').join(' '))).map(([, n]) => n);
  return { colores, patron, nombre: nombreVinilo(colores, patron), seguro, tamano, claro, ediciones, original: usados.map((f) => f.text).filter(Boolean).join(' · ') };
}
