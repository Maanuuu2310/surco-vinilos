import * as D from './discogs.js';
import { anillos, esc, funda, fondoDisco } from './disco.js';
import * as E from './escaner.js';

const $ = (id) => document.getElementById(id);
const CLAVE = 'surco.v1';
const inicial = { nombre: 'Mi colección', clave: '', orden: 'alta', discos: [] };
let estado = cargar();
let filtro = 'todos', recien = null;

function cargar() {
  try { return { ...inicial, ...JSON.parse(localStorage.getItem(CLAVE)) }; } catch { return { ...inicial }; }
}
function guardar() {
  try { localStorage.setItem(CLAVE, JSON.stringify(estado)); return true; }
  catch { avisar('No se ha podido guardar: el almacenamiento del teléfono está lleno.'); return false; }
}

const euros = (n, dec = 2) => n.toLocaleString('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: dec, maximumFractionDigits: dec });
const llano = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const plural = (n) => `${n} ${n === 1 ? 'vinilo' : 'vinilos'}`;

/* ---------- Colección ---------- */
const FILTROS = {
  todos: ['Todos', () => true],
  color: ['De color', (d) => !(d.vinilo.colores.length === 1 && d.vinilo.colores[0] === 'Negro' && d.vinilo.patron === 'liso')],
  negro: ['Negros', (d) => !FILTROS.color[1](d)],
  especial: ['Especiales', (d) => d.vinilo.ediciones.length > 0],
};
const ORDENES = {
  alta: (a, b) => b.alta - a.alta,
  precio: (a, b) => (b.precio ?? -1) - (a.precio ?? -1),
  artista: (a, b) => a.artista.localeCompare(b.artista, 'es'),
  titulo: (a, b) => a.titulo.localeCompare(b.titulo, 'es'),
  anio: (a, b) => (b.anio || 0) - (a.anio || 0),
};

function cambio(d) {
  if (!d.precioAntes || d.precio == null) return '';
  const p = ((d.precio - d.precioAntes) / d.precioAntes) * 100;
  if (Math.abs(p) < 0.1) return '';
  return `<small class="${p > 0 ? 'sube' : 'baja'}">${p > 0 ? '▲' : '▼'} ${Math.abs(p).toLocaleString('es-ES', { maximumFractionDigits: 1 })} %</small>`;
}
const lineaColor = (d) => `<span class="color"><i class="punto" style="background:${fondoDisco({ ...d.vinilo, patron: d.vinilo.colores.length > 1 ? 'mitades' : 'liso' }, 1)}"></i>${esc(d.vinilo.nombre)}</span>`;

function pintar() {
  const { discos } = estado;
  $('nombre-coleccion').textContent = estado.nombre;
  const suma = discos.reduce((t, d) => t + (d.precio || 0), 0);
  $('total').textContent = euros(suma, 0);
  $('total').classList.toggle('largo', suma >= 10000);
  $('cuenta').textContent = plural(discos.length);
  $('anillos').innerHTML = anillos([...discos].sort(ORDENES.alta));
  const sinPrecio = discos.filter((d) => d.precio == null).length;
  $('aclaracion').textContent = discos.length
    ? `Suma del precio más bajo en venta en Discogs.${sinPrecio ? ` ${sinPrecio} sin precio.` : ''}` : 'Cada anillo del disco será uno de tus vinilos, con su color.';
  $('aviso-ejemplos').hidden = !discos.some((d) => d.ejemplo);
  $('controles').hidden = !discos.length;
  $('orden').value = estado.orden;
  $('fichas').innerHTML = Object.entries(FILTROS).map(([id, [nombre, pasa]]) =>
    `<button data-filtro="${id}" aria-pressed="${id === filtro}">${nombre} <small>${discos.filter(pasa).length}</small></button>`).join('');

  const buscado = llano($('buscar').value).split(/\s+/).filter(Boolean);
  const visibles = discos.filter(FILTROS[filtro][1])
    .filter((d) => { const t = llano([d.titulo, d.artista, d.anio, d.sello, d.catno, d.vinilo.nombre, ...d.vinilo.ediciones, ...d.generos].join(' ')); return buscado.every((p) => t.includes(p)); })
    .sort(ORDENES[estado.orden] || ORDENES.alta);
  $('lista').innerHTML = visibles.map((d) => `<li><button class="fila${d.id === recien ? ' nueva' : ''}" data-disco="${esc(d.id)}">${funda(d)}
    <span class="datos"><strong>${esc(d.titulo)}</strong><em>${esc(d.artista)}</em>${lineaColor(d)}</span>
    <span class="valor">${d.precio == null ? '<span class="nada">Sin precio</span>' : euros(d.precio)}${cambio(d)}</span></button></li>`).join('');
  recien = null;

  $('vacio').hidden = visibles.length > 0;
  if (!visibles.length) $('vacio').innerHTML = discos.length
    ? '<h2>Nada por aquí</h2><p>Ningún vinilo coincide con lo que buscas.</p><button class="boton suave" data-accion="limpiar">Ver todos</button>'
    : '<h2>Añade tu primer vinilo</h2><p>Apunta con la cámara al código de barras de la funda y la ficha se rellena sola.</p><button class="boton" data-accion="escanear">Escanear un vinilo</button><button class="enlace" data-accion="ejemplos">Verla con ejemplos</button>';
}

const EJEMPLOS = [
  ['Marea de Neón', 'Clara Voltaje', 2024, 'Pink Translucent', ['Limited Edition'], 42.5, '#f0509c', '#27124a'],
  ['Kilómetro Cero', 'Los Faros', 1978, '', [], 18, '#e0a13a', '#5a2014'],
  ['Azul Doméstico', 'Nora Vidal', 2023, 'Clear w/ Blue Splatter', ['Numbered'], 36.9, '#d8e6ee', '#1f56c4'],
  ['Verano en Marte', 'Cometa Ruiz', 2021, 'Orange & Yellow Split', ['Record Store Day'], 29.95, '#f4cf2e', '#cf4a1a'],
  ['Hueso', 'Trío Salvia', 2019, 'Bone', [], 21.4, '#e8dabb', '#2f4a3c'],
];
function cargarEjemplos() {
  estado.discos = EJEMPLOS.map(([titulo, artista, anio, text, descriptions, precio, a, b], i) => ({
    id: `ejemplo-${i}`, ejemplo: true, discogsId: 4000 + i * 977, titulo, artista, anio, pais: 'España', generos: [], sello: 'Discos de ejemplo', catno: `EJ-00${i + 1}`,
    precio, alta: Date.now() - i * 1000, pistas: [], vinilo: D.leerVinilo([{ name: 'Vinyl', text, descriptions }]),
    portada: 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="${b}" d="M0 0h100v100H0z"/>${[
      `<circle cx="50" cy="58" r="30" fill="${a}"/><path fill="${b}" d="M0 62h100v3H0zM0 69h100v4H0zM0 77h100v6H0z"/>`,
      `<path fill="${a}" d="M44 0h12l26 100H18z"/><path stroke="${b}" stroke-width="3" stroke-dasharray="9 7" d="M50 0v100"/>`,
      `<path fill="${a}" d="M14 14h32v72H14zM54 14h32v32H54zM54 54h32v32H54z"/>`,
      `<circle cx="72" cy="30" r="15" fill="${a}"/><path fill="${a}" opacity=".55" d="M0 70q25-22 50 0t50 0v30H0z"/>`,
      `<path fill="none" stroke="${a}" stroke-width="7" d="M24 86V40a26 26 0 0 1 52 0v46M40 86V42a10 10 0 0 1 20 0v44"/>`][i]}</svg>`),
  }));
  guardar(); pintar();
}

/* ---------- Hoja inferior ---------- */
const hoja = $('hoja'), dentro = $('hoja-dentro');
const cabecera = (t) => `<div class="cabecera"><h2>${t}</h2><button class="cerrar" data-accion="cerrar" aria-label="Cerrar"><svg><use href="#i-cerrar"/></svg></button></div>`;
let pedido = 0; // descarta respuestas de Discogs que llegan tarde
function abrir(html) {
  dentro.innerHTML = html;
  if (!hoja.open) hoja.showModal();
  hoja.scrollTop = 0;
  return ++pedido;
}
hoja.addEventListener('click', (e) => { if (e.target === hoja) hoja.close(); });
hoja.addEventListener('close', () => { pedido++; if (vista === 'escanear' && modo === 'codigo') encender(); });

let relojToast;
function avisar(texto, boton, accion) {
  const t = $('toast'), [s, b] = t.children;
  s.textContent = texto; b.hidden = !boton; b.textContent = boton || '';
  b.onclick = () => { t.hidden = true; accion?.(); };
  // Un diálogo abierto tapa todo lo que no esté dentro de él.
  (hoja.open ? hoja : document.body).append(t);
  t.hidden = false; clearTimeout(relojToast);
  relojToast = setTimeout(() => (t.hidden = true), boton ? 7000 : 4000);
}

/* ---------- Ficha ---------- */
let abierta = null, resultados = [];

function verFicha(d, nueva) {
  abierta = d;
  const datos = [
    ['Vinilo', d.vinilo.nombre + (d.vinilo.seguro ? '' : ' (Discogs no indica el color)')], ['Edición', d.vinilo.ediciones.join(', ')], ['Año', d.anio], ['País', d.pais],
    ['Sello', d.sello], ['Catálogo', d.catno], ['Género', d.generos.join(', ')],
  ].filter(([, v]) => v);
  const repetido = nueva && estado.discos.some((x) => x.discogsId === d.discogsId && !x.ejemplo);
  abrir(`${cabecera(nueva ? '¿Es este?' : '')}<article class="ficha"><div class="ficha-foto">${funda(d)}</div>
    <h2>${esc(d.titulo)}</h2><p class="artista">${esc(d.artista)}</p>
    <p class="importe">${d.precio == null ? 'Sin precio' : euros(d.precio)}</p>
    <p class="nota">${d.ejemplo ? 'Precio inventado.' : d.precio == null ? 'Nadie lo vende ahora mismo en Discogs.' : 'El precio más bajo en venta en Discogs.'}</p>
    <dl>${datos.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    ${nueva ? '' : `<details id="editar"><summary>Cambiar el color del vinilo</summary><div id="editor"></div></details>`}
    ${d.pistas.length ? `<details><summary>Canciones</summary><ol class="pistas">${d.pistas.map((p) => `<li><span>${esc(p.n)}</span>${esc(p.t)}<span>${esc(p.d)}</span></li>`).join('')}</ol></details>` : ''}
    <div class="acciones">${nueva ? `${repetido ? '<p class="tengo">Ya tienes esta edición en tu colección.</p>' : ''}<button class="boton ancho" data-accion="anadir">${repetido ? 'Añadir otra copia' : 'Añadir a mi colección'}</button>${resultados.length > 1 ? '<button class="boton suave ancho" data-accion="volver">Ver las otras ediciones</button>' : ''}`
      : `${d.ejemplo ? '' : `<a class="boton suave ancho" href="https://www.discogs.com/release/${Number(d.discogsId)}" target="_blank" rel="noopener">Ver en Discogs</a>`}<button class="borrar" data-accion="borrar">Quitar de mi colección</button>`}</div></article>`);
  if (!nueva) pintarEditor();
}

function pintarEditor() {
  const { colores, patron } = abierta.vinilo;
  $('editor').innerHTML = `<p class="nota">Elige hasta tres colores.</p><div class="muestras">${Object.entries(D.COLORES).map(([n, h]) =>
    `<button data-color="${n}" aria-pressed="${colores.includes(n)}"><i style="background:${h}"></i>${n}</button>`).join('')}</div>
    <label class="campo"><span>Acabado</span><select id="patron">${Object.entries(D.PATRONES).map(([id, n]) => `<option value="${id}"${id === patron ? ' selected' : ''}>${n ? n[0].toUpperCase() + n.slice(1) : 'Liso'}</option>`).join('')}</select></label>`;
}
function cambiarVinilo(colores, patron) {
  abierta.vinilo = { ...abierta.vinilo, colores, patron, seguro: true, nombre: D.nombreVinilo(colores, patron) };
  guardar(); pintar(); pintarEditor();
  dentro.querySelector('.ficha-foto').innerHTML = funda(abierta);
  dentro.querySelector('dl dd').textContent = abierta.vinilo.nombre;
}

function quitar(d) {
  const i = estado.discos.indexOf(d);
  if (i < 0) return;
  estado.discos.splice(i, 1); guardar(); hoja.close(); pintar();
  avisar('Vinilo quitado.', 'Deshacer', () => { estado.discos.splice(i, 0, d); guardar(); pintar(); });
}

function anadir() {
  const d = { ...abierta, id: crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`, alta: Date.now() };
  estado.discos.push(d);
  if (!guardar()) { estado.discos.pop(); return; }
  navigator.storage?.persist?.().catch(() => {});
  recien = d.id; filtro = 'todos'; estado.orden = 'alta'; $('buscar').value = '';
  ir('coleccion'); hoja.close(); pintar(); scrollTo(0, 0);
  avisar('Añadido a tu colección.', 'Escanear otro', () => ir('escanear'));
}

/* ---------- Búsqueda en Discogs ---------- */
async function buscar(promesa, que) {
  const n = abrir(cabecera('Buscando en Discogs…') + `<p class="nota">${esc(que)}</p>`);
  try {
    const r = await promesa();
    if (n !== pedido) return;
    resultados = r;
    if (!r.length) abrir(cabecera('No lo encuentro') + `<p class="nota">Discogs no tiene ningún vinilo con «${esc(que)}». Prueba a buscarlo por artista y título.</p><div class="acciones"><button class="boton ancho" data-accion="escribir">Escribir el nombre</button></div>`);
    else if (r.length === 1) elegir(r[0].discogsId);
    else verResultados();
  } catch (e) { if (n === pedido) fallo(e); }
}
function verResultados() {
  abrir(cabecera('¿Cuál es el tuyo?') + `<p class="nota">Hay ${resultados.length} ediciones. Fíjate en el color del disco, el país y el año.</p><ul class="lista">${resultados.map((d) => `<li><button class="fila" data-resultado="${Number(d.discogsId)}">${funda(d)}
    <span class="datos"><strong>${esc(d.titulo)}</strong><em>${esc(d.artista)}</em>${d.vinilo.seguro ? lineaColor(d) : '<span class="color">Color sin indicar</span>'}<em>${esc([d.anio, d.pais, d.catno].filter(Boolean).join(', '))}</em>${estado.discos.some((x) => x.discogsId === d.discogsId) ? '<span class="color tengo">Ya lo tienes</span>' : ''}</span></button></li>`).join('')}</ul>`);
}
async function elegir(id) {
  const n = abrir(cabecera('Abriendo la ficha…'));
  try {
    const ficha = await D.leerFicha(id, estado.clave);
    if (n !== pedido) return;
    ficha.portada ||= resultados.find((r) => r.discogsId === id)?.portada || '';
    verFicha(ficha, true);
  } catch (e) { if (n === pedido) fallo(e); }
}
function fallo(e) {
  const conocido = e instanceof D.ErrorDiscogs;
  if (!conocido) console.error(e);
  abrir(cabecera('No se ha podido buscar') + `<p class="nota">${esc(conocido ? e.message : 'Algo ha fallado al leer la respuesta de Discogs. Vuelve a intentarlo.')}</p>${e.tipo === 'clave' ? '<div class="acciones"><button class="boton ancho" data-accion="ajustes">Abrir ajustes</button></div>' : ''}`);
}
function pedirClave() {
  abrir(cabecera('Falta un paso') + '<p class="nota">Para reconocer tus vinilos necesito conectarme a Discogs con una clave gratuita. Solo se configura una vez.</p><div class="acciones"><button class="boton ancho" data-accion="ajustes">Conectar con Discogs</button></div>');
}
const conCodigo = (c) => (estado.clave ? buscar(() => D.buscarPorCodigo(c, estado.clave), c) : pedirClave());

/* ---------- Pestañas y escáner ---------- */
let vista = 'coleccion', modo = 'codigo';
function ir(v) {
  vista = v;
  $('coleccion').hidden = v !== 'coleccion'; $('escanear').hidden = v !== 'escanear';
  document.querySelectorAll('[data-vista]').forEach((b) => (b.dataset.vista === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  $('toast').hidden = true;
  if (v === 'escanear' && modo === 'codigo') encender(); else apagar();
}
function cambiarModo(m) {
  modo = m;
  $('escanear').classList.toggle('texto', m === 'texto');
  $('zona-codigo').hidden = m !== 'codigo'; $('zona-texto').hidden = m !== 'texto';
  document.querySelectorAll('[data-modo]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.modo === m));
  if (m === 'codigo') encender(); else { apagar(); $('texto').focus(); }
}
function apagar() {
  E.parar($('video')); $('marco').classList.remove('activo'); $('linterna').hidden = true; $('linterna').setAttribute('aria-pressed', false);
}
async function encender() {
  if (hoja.open || document.hidden) return;
  apagar();
  $('marco').classList.remove('leido'); $('activar-camara').hidden = true;
  if (!navigator.mediaDevices?.getUserMedia) {
    $('estado').textContent = 'La cámara en directo solo funciona con la app publicada en una dirección segura (https). Mientras tanto, usa una foto.';
    return;
  }
  $('estado').textContent = 'Abriendo la cámara…';
  try {
    if (!(await E.iniciar($('video'), $('marco'), (codigo) => {
      $('marco').classList.add('leido'); navigator.vibrate?.(60); apagar(); conCodigo(codigo);
    }))) return;
    $('marco').classList.add('activo'); $('linterna').hidden = !E.hayLinterna();
    $('estado').textContent = 'Suele estar detrás de la funda. Se lee solo.';
  } catch (e) {
    if (vista !== 'escanear' || modo !== 'codigo') return;
    $('activar-camara').hidden = false;
    $('estado').textContent = e.name === 'NotAllowedError' ? 'No tengo permiso para usar la cámara. Actívalo y vuelve a intentarlo, o usa una foto.'
      : e.name === 'NotFoundError' ? 'Este aparato no tiene cámara. Puedes usar una foto.' : 'No he podido abrir la cámara. Prueba otra vez o usa una foto.';
  }
}
document.addEventListener('visibilitychange', () => {
  if (vista !== 'escanear' || modo !== 'codigo') return;
  if (document.hidden) apagar(); else encender();
});

/* ---------- Ajustes ---------- */
function verAjustes() {
  abrir(`${cabecera('Ajustes')}
  <section class="ajuste"><h3>Conexión con Discogs</h3>
    <p class="nota">${estado.clave ? 'Ya hay una clave guardada en este aparato.' : 'De aquí salen la portada, el color y el precio de cada vinilo.'}</p>
    <ol><li>Entra en <a href="https://www.discogs.com/settings/developers" target="_blank" rel="noopener">la página de claves de Discogs</a> con tu cuenta.</li><li>Pulsa «Generate new token».</li><li>Copia la clave y pégala aquí.</li></ol>
    <form id="form-clave"><label class="campo"><span>Tu clave</span><input id="clave" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" required placeholder="${estado.clave ? 'Pega otra para cambiarla' : 'Pega la clave'}"></label>
    <button class="boton">Guardar clave</button><p class="mensaje" id="msg-clave" role="status"></p></form></section>
  <section class="ajuste"><label class="campo"><span>Nombre de la colección</span><input id="nombre" maxlength="32" value="${esc(estado.nombre)}"></label></section>
  <section class="ajuste"><h3>Precios</h3><p class="nota">Vuelve a consultar el precio de cada vinilo. Tarda algo más de un segundo por disco.</p>
    <button class="boton suave" data-accion="precios">Actualizar precios</button><p class="mensaje" id="msg-precios" role="status"></p></section>
  <section class="ajuste"><h3>Copia de seguridad</h3><p class="nota">Tu colección vive solo en este aparato. Guarda una copia de vez en cuando. La clave de Discogs no se incluye.</p>
    <button class="boton suave" data-accion="exportar">Guardar copia</button> <label class="boton suave">Recuperar copia<input type="file" id="importar" accept="application/json,.json" class="oculto"></label><p class="mensaje" id="msg-copia" role="status"></p></section>
  <p class="nota">Datos ofrecidos por <a href="https://www.discogs.com" target="_blank" rel="noopener">Discogs</a>. Esta aplicación usa la API de Discogs, pero no está afiliada, patrocinada ni respaldada por Discogs.</p>`);
}
const decir = (id, texto, tipo = '') => { const m = $(id); if (m) { m.textContent = texto; m.className = `mensaje ${tipo}`; } };

let actualizando = false;
async function actualizarPrecios(boton) {
  if (actualizando) return;
  const lista = estado.discos.filter((d) => !d.ejemplo);
  if (!lista.length) return decir('msg-precios', 'Todavía no hay vinilos que actualizar.');
  if (!estado.clave) return decir('msg-precios', 'Primero guarda tu clave de Discogs.', 'mal');
  actualizando = true; boton.disabled = true;
  try {
    for (const [i, d] of lista.entries()) {
      decir('msg-precios', `Consultando ${i + 1} de ${lista.length}…`);
      const { precio } = await D.leerFicha(d.discogsId, estado.clave);
      if (precio != null && d.precio != null && precio !== d.precio) d.precioAntes = d.precio;
      if (precio != null) d.precio = precio;
      if (i < lista.length - 1) await new Promise((r) => setTimeout(r, 1100));
    }
    decir('msg-precios', 'Precios al día.', 'bien');
  } catch (e) { decir('msg-precios', e instanceof D.ErrorDiscogs ? e.message : 'No se han podido actualizar todos los precios.', 'mal'); }
  guardar(); pintar(); actualizando = false; boton.disabled = false;
}

async function exportar() {
  const datos = JSON.stringify({ app: 'surco', nombre: estado.nombre, discos: estado.discos.filter((d) => !d.ejemplo) }, null, 1);
  const archivo = new File([datos], `vinilos-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' });
  if (navigator.canShare?.({ files: [archivo] }) && matchMedia('(pointer:coarse)').matches) {
    try { await navigator.share({ files: [archivo] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(archivo), download: archivo.name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const txt = (v) => (typeof v === 'string' || typeof v === 'number' ? v : '');
function sanear(d) {
  const v = d.vinilo || {};
  const colores = (Array.isArray(v.colores) ? v.colores : []).filter((c) => c in D.COLORES).slice(0, 3);
  if (!colores.length) colores.push('Negro');
  const patron = v.patron in D.PATRONES ? v.patron : 'liso';
  const num = (n) => (typeof n === 'number' && Number.isFinite(n) ? n : null);
  const textos = (l) => (Array.isArray(l) ? l.filter((x) => typeof x === 'string') : []);
  return {
    id: String(d.id), discogsId: Number(d.discogsId) || 0, titulo: String(d.titulo), artista: String(txt(d.artista)), anio: txt(d.anio), pais: txt(d.pais), sello: txt(d.sello), catno: txt(d.catno),
    generos: textos(d.generos), portada: String(d.portada || '').startsWith('https://') ? d.portada : '', precio: num(d.precio), precioAntes: num(d.precioAntes), alta: num(d.alta) || Date.now(),
    pistas: (Array.isArray(d.pistas) ? d.pistas : []).map((p) => ({ n: txt(p?.n), t: txt(p?.t), d: txt(p?.d) })),
    vinilo: { colores, patron, seguro: !!v.seguro, ediciones: textos(v.ediciones), nombre: D.nombreVinilo(colores, patron) },
  };
}
async function importar(archivo) {
  try {
    const datos = JSON.parse(await archivo.text());
    if (datos.app !== 'surco' || !Array.isArray(datos.discos)) throw 0;
    const ya = new Set(estado.discos.map((d) => d.id));
    const nuevos = datos.discos.filter((d) => d && d.id && d.titulo && !ya.has(String(d.id))).map(sanear);
    estado.discos.push(...nuevos); guardar(); pintar();
    decir('msg-copia', nuevos.length ? `Recuperados: ${plural(nuevos.length)}.` : 'Ya tenías todos los vinilos de esa copia.', 'bien');
  } catch { decir('msg-copia', 'Ese archivo no es una copia de esta aplicación.', 'mal'); }
}

/* ---------- Eventos ---------- */
const ACCIONES = {
  cerrar: () => hoja.close(), limpiar: () => { filtro = 'todos'; $('buscar').value = ''; pintar(); },
  escanear: () => ir('escanear'), ejemplos: cargarEjemplos, ajustes: verAjustes, anadir, volver: verResultados,
  borrar: () => quitar(abierta), escribir: () => { cambiarModo('texto'); hoja.close(); $('texto').focus(); },
  precios: actualizarPrecios, exportar,
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const { accion, vista: v, modo: m, filtro: f, disco, resultado, color } = b.dataset;
  if (accion) ACCIONES[accion](b);
  else if (v) ir(v);
  else if (m) cambiarModo(m);
  else if (f) { filtro = f; pintar(); }
  else if (disco) { resultados = []; verFicha(estado.discos.find((d) => d.id === disco)); }
  else if (resultado) elegir(Number(resultado));
  else if (color) {
    let c = [...abierta.vinilo.colores];
    if (c.includes(color)) { if (c.length === 1) return; c = c.filter((x) => x !== color); }
    else c = c.length === 1 && c[0] === 'Negro' && !abierta.vinilo.seguro ? [color] : [...c, color].slice(-3);
    let { patron } = abierta.vinilo;
    if (c.length > 1 && (patron === 'liso' || patron === 'translucido')) patron = 'mitades';
    if (c.length === 1 && patron === 'mitades') patron = 'liso';
    cambiarVinilo(c, patron);
    dentro.querySelector(`[data-color="${color}"]`)?.focus();
  }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'orden') { estado.orden = t.value; guardar(); pintar(); }
  if (t.id === 'patron') cambiarVinilo(abierta.vinilo.colores, t.value);
  if (t.id === 'nombre') { estado.nombre = t.value.trim() || inicial.nombre; guardar(); pintar(); }
  if (t.id === 'importar' && t.files[0]) { importar(t.files[0]); t.value = ''; }
  if (t.id === 'foto' && t.files[0]) {
    $('estado').textContent = 'Leyendo la foto…';
    const archivo = t.files[0];
    E.leerFoto(archivo).catch(() => '').then((c) => { if (c) { apagar(); conCodigo(c); } else $('estado').textContent = 'No veo ningún código de barras en esa foto. Prueba más cerca y con buena luz.'; });
    t.value = '';
  }
});
document.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (e.target.id === 'form-texto') {
    const q = $('texto').value.trim();
    $('texto').blur();
    if (q) estado.clave ? buscar(() => D.buscarPorTexto(q, estado.clave), q) : pedirClave();
  }
  if (e.target.id === 'form-clave') {
    const clave = $('clave').value.trim();
    decir('msg-clave', 'Comprobando…');
    try { await D.comprobarClave(clave); estado.clave = clave; guardar(); if ($('clave')) $('clave').value = ''; decir('msg-clave', 'Conectado. Ya puedes escanear.', 'bien'); }
    catch (err) { decir('msg-clave', err.tipo === 'clave' ? 'Discogs no reconoce esa clave. Cópiala otra vez entera.' : err.message, 'mal'); }
  }
});
$('buscar').addEventListener('input', pintar);
$('abrir-ajustes').addEventListener('click', verAjustes);
$('activar-camara').addEventListener('click', encender);
$('linterna').addEventListener('click', async (e) => {
  const b = e.currentTarget, on = b.getAttribute('aria-pressed') !== 'true';
  try { await E.linterna(on); b.setAttribute('aria-pressed', on); } catch { b.hidden = true; }
});
$('quitar-ejemplos').addEventListener('click', () => { estado.discos = estado.discos.filter((d) => !d.ejemplo); guardar(); pintar(); });
// Las portadas que no cargan dejan ver el "Sin foto" de debajo.
document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.remove(); }, true);

pintar();
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
