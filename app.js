import * as D from './discogs.js';
import { esc, funda, fondoDisco, imagen, recorte } from './disco.js';
import { buscarEtiqueta, etiquetaDeDiscogs } from './etiqueta.js';
import * as E from './escaner.js';

const $ = (id) => document.getElementById(id);
const CLAVE = 'surco.v1';
const inicial = { nombre: 'Mi colección', clave: '', orden: 'alta', discos: [] };
let estado = cargar();
const SIN_FILTROS = { tipo: '', especial: false, genero: '', decada: '' };
let filtros = { ...SIN_FILTROS }, recien = null, eligiendo = null; // eligiendo: conjunto de vinilos marcados

function cargar() {
  try { return { ...inicial, ...JSON.parse(localStorage.getItem(CLAVE)) }; } catch { return { ...inicial }; }
}
function guardar() {
  try { localStorage.setItem(CLAVE, JSON.stringify(estado)); return true; }
  catch { avisar('No se ha podido guardar: el almacenamiento del teléfono está lleno.'); return false; }
}

const euros = (n, dec = 2) => `${n < 0 ? '−' : ''}€${Math.abs(n).toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;
const signo = (n) => (n > 0 ? '+' : '') + euros(n);
const porcien = (n) => `${Math.abs(n).toLocaleString('es-ES', { maximumFractionDigits: 1 })}%`;
const llano = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const plural = (n) => `${n} ${n === 1 ? 'vinilo' : 'vinilos'}`;

/* ---------- Colección ---------- */
const esColor = (d) => !(d.vinilo.colores.length === 1 && d.vinilo.colores[0] === 'Negro' && d.vinilo.patron === 'liso');
const decadaDe = (d) => (d.anio ? `${Math.floor(d.anio / 10) * 10}` : '');
const pasa = (d) => (!filtros.tipo || (filtros.tipo === 'color') === esColor(d)) && (!filtros.especial || d.vinilo.ediciones.length > 0)
  && (!filtros.genero || d.generos.includes(filtros.genero)) && (!filtros.decada || decadaDe(d) === filtros.decada);
const cuantosFiltros = () => Object.values(filtros).filter(Boolean).length;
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
  return `<small class="${p > 0 ? 'sube' : 'baja'}">${p > 0 ? '▲' : '▼'} ${porcien(p)}</small>`;
}
const medida = (d) => (d.vinilo.tamano && d.vinilo.tamano !== 12 ? `${d.vinilo.tamano}"` : ''); // solo se avisa si no es un LP
const lineaColor = (d) => `<span class="color"><i class="punto" style="background:${fondoDisco({ ...d.vinilo, patron: d.vinilo.colores.length > 1 ? 'mitades' : 'liso' }, 1)}"></i>${esc(d.vinilo.nombre)}</span>`;

function visibles() {
  const buscado = llano($('buscar').value).split(/\s+/).filter(Boolean);
  return estado.discos.filter(pasa)
    .filter((d) => { const t = llano([d.titulo, d.artista, d.anio, d.sello, d.catno, d.vinilo.nombre, ...d.vinilo.ediciones, ...d.generos].join(' ')); return buscado.every((p) => t.includes(p)); })
    .sort(ORDENES[estado.orden] || ORDENES.alta);
}

function pintar() {
  const { discos } = estado, n = discos.length;
  $('nombre-coleccion').textContent = estado.nombre;
  const suma = discos.reduce((t, d) => t + (d.precio || 0), 0);
  $('total').textContent = euros(suma, 0);
  $('total').classList.toggle('largo', suma >= 100000);
  $('cuenta').textContent = `${n} ${n === 1 ? 'título' : 'títulos'}`;
  $('aviso-ejemplos').hidden = !discos.some((d) => d.ejemplo);
  $('controles').hidden = $('rentabilidad').hidden = $('hojear').hidden = !n;
  $('orden').value = estado.orden;

  const lista = visibles();
  $('hojear').disabled = !lista.length;
  $('hojear').innerHTML = `<span class="abanico" aria-hidden="true">${[1, 0, 2].map((i) => (lista[i] ? `<span>${lista[i].portada ? imagen(lista[i].portada) : ''}</span>` : '')).join('')}</span>
    <span class="hojear-texto"><strong>${lista.length === 1 ? 'Mira tu disco' : `Hojea tus ${lista.length} discos`}</strong><small>Vista 3D</small></span><svg><use href="#i-sigue"/></svg>`;
  $('n-color').textContent = discos.filter(esColor).length;
  $('f-color').setAttribute('aria-pressed', filtros.tipo === 'color');
  const otros = cuantosFiltros() - (filtros.tipo === 'color' ? 1 : 0);
  $('n-filtros').textContent = otros || '';
  $('f-filtros').classList.toggle('activo', otros > 0);
  $('f-elegir').setAttribute('aria-pressed', !!eligiendo);
  $('f-elegir').lastElementChild.textContent = eligiendo ? 'Listo' : 'Seleccionar';

  const caja = Math.max(1, Math.ceil(n / 10)), en = n - (caja - 1) * 10;
  $('caja').innerHTML = `<div class="huecos" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<i${i < en ? ' class="lleno"' : ''}></i>`).join('')}</div><p>${caja > 1 ? `Caja ${caja} · ` : ''}${en} de 10 · ${en === 10 ? 'Caja llena' : 'Llena la caja'}</p>`;

  $('lista').innerHTML = lista.map((d) => `<li><button class="fila${d.id === recien ? ' nueva' : ''}" data-disco="${esc(d.id)}"${eligiendo ? ` aria-pressed="${eligiendo.has(d.id)}"` : ''}>${funda(d)}
    <span class="datos"><strong>${esc(d.titulo)}</strong><em>${esc(d.artista)}</em><span class="mono">${esc([medida(d), d.anio, d.generos[0]].filter(Boolean).join(' · '))}</span></span>
    <span class="valor">${d.precio == null ? '<span class="nada">Sin precio</span>' : euros(d.precio)}${cambio(d)}</span></button></li>`).join('');
  recien = null;

  $('pestanas').hidden = !!eligiendo; $('seleccion').hidden = !eligiendo;
  if (eligiendo) { $('n-elegidos').textContent = eligiendo.size ? `${eligiendo.size} ${eligiendo.size === 1 ? 'elegido' : 'elegidos'}` : 'Toca los que quieras quitar'; $('quitar-elegidos').disabled = !eligiendo.size; }

  const q = $('buscar').value.trim();
  $('en-discogs').hidden = !q; $('en-discogs').textContent = `Buscar «${q}» en Discogs`;
  $('vacio').hidden = lista.length > 0;
  if (!lista.length) $('vacio').innerHTML = n
    ? '<h2>Nada por aquí</h2><p>Ningún vinilo tuyo coincide.</p><button class="enlace" data-accion="limpiar">Ver todos</button>'
    : '<h2>Añade tu primer vinilo</h2><p>Apunta con la cámara al código de barras de la funda y la ficha se rellena sola.</p><button class="boton" data-accion="escanear">Escanear un vinilo</button><button class="enlace" data-accion="ejemplos">Verla con ejemplos</button>';
}

function verFiltros() {
  const generos = [...new Set(estado.discos.flatMap((d) => d.generos))].sort((a, b) => a.localeCompare(b, 'es'));
  const decadas = [...new Set(estado.discos.map(decadaDe).filter(Boolean))].sort();
  const grupo = (titulo, campo, opciones) => (opciones.length ? `<section class="grupo"><h3>${titulo}</h3><div>${opciones.map(([v, t]) =>
    `<button class="chip" data-campo="${campo}" data-valor="${esc(v)}" aria-pressed="${String(filtros[campo]) === String(v)}">${esc(t)}</button>`).join('')}</div></section>` : '');
  abrir(cabecera('Filtros') + grupo('Vinilo', 'tipo', [['color', 'De color'], ['negro', 'Negros']]) + grupo('Edición', 'especial', [['true', 'Especiales']])
    + grupo('Década', 'decada', decadas.map((x) => [x, `${x}s`])) + grupo('Género', 'genero', generos.map((x) => [x, x]))
    + `<div class="acciones"><button class="boton ancho" data-accion="cerrar">Ver ${plural(visibles().length)}</button>${cuantosFiltros() ? '<button class="enlace" data-accion="sinFiltros">Quitar filtros</button>' : ''}</div>`);
}

function verRentabilidad() {
  const con = estado.discos.filter((d) => d.pagado != null && d.precio != null), sin = estado.discos.filter((d) => d.pagado == null);
  const pagado = con.reduce((t, d) => t + d.pagado, 0), vale = con.reduce((t, d) => t + d.precio, 0);
  const fila = (d, valor) => `<li><button class="fila" data-disco="${esc(d.id)}">${funda(d)}<span class="datos"><strong>${esc(d.titulo)}</strong><em>${esc(d.artista)}</em></span><span class="valor">${valor}</span></button></li>`;
  abrir(`${cabecera('Tu rentabilidad')}${con.length ? `<p class="total ${vale >= pagado ? 'sube' : 'baja'}">${signo(vale - pagado)}</p>
    <p class="nota">Pagaste ${euros(pagado)} por ${plural(con.length)} que ahora se ${con.length === 1 ? 'vende' : 'venden'} desde ${euros(vale)}.</p>
    <ul class="lista con-valor">${con.sort((a, b) => (b.precio - b.pagado) - (a.precio - a.pagado)).map((d) => fila(d, `<span class="${d.precio >= d.pagado ? 'sube' : 'baja'}">${signo(d.precio - d.pagado)}</span>`)).join('')}</ul>`
    : '<p class="nota">Abre un vinilo, toca Editar y escribe lo que te costó. Aquí verás cuánto ganas o pierdes con cada uno.</p>'}
    ${sin.length ? `<h3 class="separa">Falta lo que pagaste</h3><ul class="lista con-valor">${sin.map((d) => fila(d, '<span class="nada">Añadir</span>')).join('')}</ul>` : ''}`);
}

/* ---------- Vista 3D ---------- */
function hojear() {
  const lista = visibles();
  abrir(`<div class="tresd"><button class="flotante" data-accion="cerrar" aria-label="Volver"><svg><use href="#i-atras"/></svg></button>
    <div class="carril" id="carril" tabindex="0" aria-label="Tus discos">${lista.map((d) => `<button data-disco="${esc(d.id)}" aria-label="${esc(`${d.titulo}, ${d.artista}`)}"><span class="tapa">Sin foto${d.portada ? imagen(d.portada) : ''}</span></button>`).join('')}</div>
    <div class="pie3d" id="pie3d"></div></div>`, true);
  const carril = $('carril'), piezas = [...carril.children];
  let actual = -1, espera = 0;
  const colocar = () => {
    espera = 0;
    const paso = piezas[1] ? piezas[1].offsetLeft - piezas[0].offsetLeft : 1, pos = carril.scrollLeft / paso;
    piezas.forEach((p, i) => {
      const o = Math.max(-3, Math.min(3, i - pos)), l = Math.max(-1, Math.min(1, o));
      p.firstElementChild.style.transform = `translateX(${(-o * 34).toFixed(1)}%) translateZ(${(-Math.abs(l) * 130 - Math.abs(o) * 30).toFixed(0)}px) rotateY(${(-l * 58).toFixed(1)}deg)`;
      p.style.zIndex = 50 - Math.round(Math.abs(i - pos) * 2);
    });
    const i = Math.max(0, Math.min(piezas.length - 1, Math.round(pos)));
    if (i !== actual) { actual = i; const d = lista[i]; $('pie3d').innerHTML = `<h2>${esc(d.titulo)}</h2><p class="artista">${esc(d.artista)}</p><p class="mono">${i + 1} de ${lista.length}${d.precio == null ? '' : ` · ${euros(d.precio)}`}</p>`; }
  };
  carril.addEventListener('scroll', () => { espera ||= requestAnimationFrame(colocar); }, { passive: true });
  colocar();
}

const EJEMPLOS = [
  ['Marea de Neón', 'Clara Voltaje', 2024, 'Pink Translucent', ['Limited Edition'], 42.5, '#f0509c', '#27124a'],
  ['Kilómetro Cero', 'Los Faros', 1978, '', [], 18, '#e0a13a', '#5a2014'],
  ['Azul Doméstico', 'Nora Vidal', 2023, 'Clear w/ Blue Splatter', ['Numbered'], 36.9, '#d8e6ee', '#1f56c4'],
  ['Verano en Marte', 'Cometa Ruiz', 2021, 'Orange & Yellow Split', ['Record Store Day'], 29.95, '#f4cf2e', '#cf4a1a'],
  ['Hueso', 'Trío Salvia', 2019, 'Bone', ['7"'], 21.4, '#e8dabb', '#2f4a3c'],
];
function cargarEjemplos() {
  estado.discos = EJEMPLOS.map(([titulo, artista, anio, text, descriptions, precio, a, b], i) => ({
    id: `ejemplo-${i}`, ejemplo: true, discogsId: 4000 + i * 977, titulo, artista, anio, pais: 'España', generos: [['Pop', 'Rock', 'Electrónica', 'Rock', 'Jazz'][i]], pagado: [28, null, 39, null, null][i], sello: 'Discos de ejemplo', catno: `EJ-00${i + 1}`,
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
function abrir(html, pagina) {
  dentro.innerHTML = html;
  hoja.classList.toggle('pagina', !!pagina);
  if (!hoja.open) hoja.showModal();
  hoja.scrollTop = 0;
  return ++pedido;
}
hoja.addEventListener('click', (e) => { if (e.target === hoja) hoja.close(); });
hoja.addEventListener('close', () => { if (hoja.open) return; pedido++; if (vista === 'escanear' && modo === 'codigo') encender(); });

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

function hace(t) {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'ahora mismo' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : m < 2880 ? 'hace 1 día' : `hace ${Math.round(m / 1440)} días`;
}
function bloqueValor(d, nueva) {
  let pagado = '';
  if (!nueva) {
    if (d.pagado == null) pagado = '<p class="pista-editar">Toca EDITAR para añadir lo que pagaste y seguir la rentabilidad</p>';
    else if (d.precio == null) pagado = `<p>Pagaste ${euros(d.pagado)}</p>`;
    else { const g = d.precio - d.pagado; pagado = `<p>Pagaste ${euros(d.pagado)} · <span class="${g >= 0 ? 'sube' : 'baja'}">${signo(g)}${d.pagado ? ` (${g >= 0 ? '▲' : '▼'} ${porcien((g / d.pagado) * 100)})` : ''}</span></p>`; }
  }
  return `<p class="mono">Valor actual</p><p class="importe">${d.precio == null ? 'Sin precio' : euros(d.precio)}</p>
    <p>${d.ejemplo ? 'Precio inventado, es un ejemplo' : d.precio == null ? 'Nadie lo vende ahora mismo en Discogs' : 'Estimación, no una tasación'}</p>
    ${d.visto ? `<p class="mono claro">Actualizado ${hace(d.visto)}</p>` : ''}${d.copias && d.precio != null ? `<p>${d.copias === 1 ? '1 copia' : `${d.copias} copias`} a la venta, desde ${euros(d.precio)}</p>` : ''}${pagado}`;
}

const datosFicha = (d) => [
    ['Vinilo', d.vinilo.nombre + (d.vinilo.seguro ? '' : ' (Discogs no indica el color)')], ['Tamaño', d.vinilo.tamano ? `${String(d.vinilo.tamano).replace('.', ',')} pulgadas` : ''],
    ['Edición', d.vinilo.ediciones.join(', ')], ['País', d.pais],
    ['Catálogo', d.catno], ['Género', d.generos.join(', ')],
  ].filter(([, v]) => v).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('');

function verFicha(d, nueva) {
  abierta = d;
  const repetido = nueva && estado.discos.some((x) => x.discogsId === d.discogsId && !x.ejemplo);
  abrir(`<article class="ficha">
    <div class="ambiente" aria-hidden="true">${d.portada ? imagen(d.portada) : ''}</div>
    <div class="mandos"><button class="flotante" data-accion="${nueva && resultados.length > 1 ? 'volver' : 'cerrar'}" aria-label="Volver"><svg><use href="#i-atras"/></svg></button>${nueva ? '' : '<button class="flotante ancha" data-accion="editar"><svg><use href="#i-lapiz"/></svg>Editar</button>'}</div>
    <button class="escena" id="escena" data-accion="separar" aria-expanded="false" aria-label="Sacar el disco de detrás de la portada">${funda(d, true)}</button>
    <div class="cuerpo"><p class="mono">${esc([d.anio, d.sello].filter(Boolean).join(' · '))}</p>
    <h2>${esc(d.titulo)}</h2><p class="artista">${esc(d.artista)}</p>
    <div class="bloque-valor" id="bloque-valor">${bloqueValor(d, nueva)}</div>
    <dl id="datos-ficha">${datosFicha(d)}</dl>
    <p class="nota" id="nota-etiqueta" role="status"></p>
    ${d.pistas.length ? `<details><summary>Canciones</summary><ol class="pistas">${d.pistas.map((p) => `<li><span>${esc(p.n)}</span>${esc(p.t)}<span>${esc(p.d)}</span></li>`).join('')}</ol></details>` : ''}
    <div class="acciones">${nueva ? `${repetido ? '<p class="tengo">Ya tienes esta edición en tu colección.</p>' : ''}<button class="boton ancho" data-accion="anadir">${repetido ? 'Añadir otra copia' : 'Añadir a mi colección'}</button>`
      : d.ejemplo ? '' : `<a class="boton suave ancho" href="https://www.discogs.com/release/${Number(d.discogsId)}" target="_blank" rel="noopener">Ver en Discogs</a>`}</div></div></article>`, true);
  completar(d, nueva);
}

const enPantalla = (d) => hoja.open && abierta === d && $('escena');
// Cambia el dibujo sin repetir la entrada ni mover el disco de donde esté.
function repintarEscena(d) {
  if (enPantalla(d)) { $('escena').innerHTML = funda(d, true); $('escena').classList.add('hecha'); }
}
const buscando = new Set();
function notaEtiqueta(d) {
  if (!enPantalla(d)) return;
  $('nota-etiqueta').textContent = d.ejemplo ? '' : buscando.has(d) && !d.etiqueta ? 'Buscando la foto de la etiqueta…'
    : d.etiqueta?.otra ? `La etiqueta es de otra versión de este disco${d.etiqueta.de ? ` (${d.etiqueta.de})` : ''}. Puedes cambiarla en Editar.`
    : d.etiqueta === null ? 'No he encontrado foto de la etiqueta, así que uso la portada. Puedes elegir una en Editar.' : '';
}
// Al abrir una ficha pone al día el precio (si tiene más de 12 horas) y busca la etiqueta si aún no se ha buscado.
async function completar(d, nueva) {
  if (d.ejemplo || buscando.has(d)) return notaEtiqueta(d);
  // Los guardados antes de buscar en todas las versiones (sin la marca «busca: 3») se vuelven a buscar una vez.
  const mejorable = () => d.busca !== 3 && (!d.etiqueta || d.etiqueta.otra);
  const buscaEtiqueta = mejorable();
  if (buscaEtiqueta) { buscando.add(d); notaEtiqueta(d); } else notaEtiqueta(d);
  const guardado = () => estado.discos.includes(d);
  const alDia = async () => {
    if (nueva || !estado.clave || (d.fotos && d.master !== undefined && d.vinilo.tamano && Date.now() - (d.visto || 0) <= 432e5)) return;
    try {
      const f = await D.leerFicha(d.discogsId, estado.clave);
      const sinMedida = !d.vinilo.tamano;
      ponerPrecio(d, f);
      if (guardado()) { guardar(); pintar(); }
      if (enPantalla(d)) {
        $('bloque-valor').innerHTML = bloqueValor(d);
        if (sinMedida) { $('datos-ficha').innerHTML = datosFicha(d); repintarEscena(d); }
      }
    } catch { /* se queda el último precio conocido */ }
  };
  const precio = alDia();
  if (!buscaEtiqueta) return;
  try {
    if (!d.fotos || d.master === undefined || !d.vinilo.tamano) await precio;
    const e = await buscarEtiqueta(d, estado.clave, (v) => {
      if (!mejorable()) return;
      d.etiqueta = v;
      if (guardado()) guardar();
      repintarEscena(d); notaEtiqueta(d);
    });
    const antes = d.etiqueta?.url;
    // Mientras tanto puede haberse elegido una a mano.
    if (mejorable()) { d.etiqueta = e || d.etiqueta || null; if (d.fotos) d.busca = 3; }
    if (guardado()) guardar();
    if (d.etiqueta && d.etiqueta.url !== antes) repintarEscena(d);
  } catch {
    buscando.delete(d);
    if (enPantalla(d)) $('nota-etiqueta').textContent = 'No he podido buscar la foto de la etiqueta. Lo intentaré la próxima vez que abras este disco.';
    return;
  }
  buscando.delete(d); notaEtiqueta(d);
}
function ponerPrecio(d, { precio, copias, visto, codigo, fotos, master, vinilo }) {
  if (precio != null && d.precio != null && precio !== d.precio) d.precioAntes = d.precio;
  if (precio != null) d.precio = precio;
  Object.assign(d, { copias, visto, codigo, fotos, master });
  // Los guardados antes de distinguir tamaños lo aprenden aquí; lo elegido a mano se respeta.
  if (!d.vinilo.tamano) Object.assign(d.vinilo, { tamano: vinilo.tamano, claro: vinilo.claro });
}

/* ---------- Editar ---------- */
function verEditar() {
  const d = abierta;
  abrir(`<div class="cabecera"><button class="cerrar" data-accion="ficha" aria-label="Volver a la ficha"><svg><use href="#i-atras"/></svg></button><h2>Editar</h2><button class="enlace" data-accion="ficha">Listo</button></div>
    <label class="campo"><span>Lo que pagaste, en euros</span><input id="pagado" inputmode="decimal" autocomplete="off" placeholder="Por ejemplo, 24,90" value="${d.pagado == null ? '' : String(d.pagado).replace('.', ',')}"></label><p class="mensaje mal" id="msg-pagado" role="status"></p>
    <section class="ajuste"><h3>Etiqueta del disco</h3><div class="muestra-etiqueta">${funda(d, true)}</div>${d.ejemplo ? '<p class="nota">En los discos de ejemplo se usa la portada.</p>' : '<button class="boton suave" data-accion="etiquetas">Elegir otra foto</button>'}</section>
    <section class="ajuste"><h3>Color del vinilo</h3><div id="editor"></div></section>
    <div class="acciones"><button class="borrar" data-accion="borrar">Quitar de mi colección</button></div>`, true);
  pintarEditor();
}
async function verEtiquetas() {
  const d = abierta, volver = '<div class="cabecera"><button class="cerrar" data-accion="editar" aria-label="Volver"><svg><use href="#i-atras"/></svg></button><h2>Elige la foto</h2><span></span></div>';
  if (!d.fotos && !estado.clave) return pedirClave();
  const n = abrir(`${volver}<p class="nota">Cargando las fotos de Discogs…</p>`, true);
  if (!d.fotos) {
    try { ponerPrecio(d, await D.leerFicha(d.discogsId, estado.clave)); guardar(); } catch (e) { if (n === pedido) fallo(e); return; }
    if (n !== pedido) return;
  }
  abrir(`${volver}<p class="nota">${d.fotos.length ? 'Toca una en la que se vea la etiqueta del centro del disco.' : 'Discogs no tiene fotos de esta edición.'}</p>
    <div class="galeria">${d.fotos.map((u, i) => `<button data-foto="${i}" aria-label="Foto ${i + 1}">${imagen(u)}</button>`).join('')}</div>
    <div class="acciones"><button class="enlace" data-accion="sinEtiqueta">Usar la portada</button><button class="enlace" data-accion="otraVez">Buscarla automáticamente</button></div>`, true);
}
// Ajuste a mano: se arrastra y se amplía la foto hasta que la etiqueta llene el círculo.
function ajustarEtiqueta(url) {
  const d = abierta, entera = d.vinilo.patron === 'foto';
  const n = abrir(`<div class="cabecera"><button class="cerrar" data-accion="etiquetas" aria-label="Volver"><svg><use href="#i-atras"/></svg></button><h2>Encaja ${entera ? 'el disco' : 'la etiqueta'}</h2><span></span></div>
    <p class="nota">Arrastra y amplía hasta que ${entera ? 'el disco' : 'la etiqueta'} llene el círculo.</p>
    <div class="encaje" id="encaje"></div>
    <label class="campo"><span>Tamaño</span><input type="range" id="zoom" min="1" max="6" step="0.01" value="1"></label>
    <button class="boton ancho" id="guardar-etiqueta" disabled>Guardar</button>`, true);
  const e = { url, x: 0.5, y: 0.5, r: 0.5, a: 1, ...(entera && { entera }) };
  const img = new Image(); img.referrerPolicy = 'no-referrer';
  const dibujar = () => { $('encaje').innerHTML = recorte(e, 'hueco'); };
  img.onerror = () => { if (n === pedido) $('encaje').textContent = 'Esta foto no se ha podido cargar. Prueba con otra.'; };
  img.onload = () => {
    if (n !== pedido) return;
    e.a = img.naturalWidth / img.naturalHeight;
    const base = Math.min(1, 1 / e.a) / 2; // círculo más grande que cabe en la foto
    e.r = base; dibujar(); $('guardar-etiqueta').disabled = false;
    const limitar = () => { const ry = e.r * e.a; e.x = Math.min(1 - e.r, Math.max(e.r, e.x)); e.y = Math.min(1 - ry, Math.max(ry, e.y)); };
    $('zoom').oninput = (ev) => { e.r = base / ev.target.value; limitar(); dibujar(); };
    let ultimo = null; const caja = $('encaje');
    caja.onpointerdown = (ev) => { ultimo = ev; caja.setPointerCapture(ev.pointerId); };
    caja.onpointermove = (ev) => {
      if (!ultimo || ev.pointerId !== ultimo.pointerId) return;
      const k = (2 * e.r) / caja.clientWidth;
      e.x -= (ev.clientX - ultimo.clientX) * k; e.y -= (ev.clientY - ultimo.clientY) * k * e.a;
      ultimo = ev; limitar(); dibujar();
    };
    caja.onpointerup = caja.onpointercancel = () => { ultimo = null; };
    $('guardar-etiqueta').onclick = () => { d.etiqueta = e; d.busca = 3; guardar(); verFicha(d); };
  };
  img.src = url;
}

function pintarEditor() {
  const { colores, patron, tamano = 12 } = abierta.vinilo;
  $('editor').innerHTML = `<p class="nota">Elige hasta tres colores.</p><div class="muestras">${Object.entries(D.COLORES).map(([n, h]) =>
    `<button data-color="${n}" aria-pressed="${colores.includes(n)}"><i style="background:${h}"></i>${n}</button>`).join('')}</div>
    <label class="campo"><span>Acabado</span><select id="patron">${Object.entries(D.PATRONES).map(([id, n]) => `<option value="${id}"${id === patron ? ' selected' : ''}>${n ? n[0].toUpperCase() + n.slice(1) : 'Liso'}</option>`).join('')}</select></label>
    <label class="campo"><span>Tamaño</span><select id="tamano">${[...new Set([12, 10, 7, tamano])].map((n) => `<option value="${n}"${n === tamano ? ' selected' : ''}>${String(n).replace('.', ',')} pulgadas${n === 12 ? ' (LP)' : n === 7 ? ' (single)' : ''}</option>`).join('')}</select></label>`;
}
function cambiarVinilo(colores, patron) {
  abierta.vinilo = { ...abierta.vinilo, colores, patron, claro: patron !== 'liso' && !!abierta.vinilo.claro, seguro: true, nombre: D.nombreVinilo(colores, patron) };
  guardar(); pintar(); pintarEditor(); pintarMuestra();
}
function pintarMuestra() {
  const m = dentro.querySelector('.muestra-etiqueta'); if (m) m.innerHTML = funda(abierta, true);
}

function quitar(fuera) {
  const antes = estado.discos;
  estado.discos = antes.filter((d) => !fuera.includes(d));
  eligiendo = null; guardar(); hoja.close(); pintar();
  avisar(fuera.length === 1 ? 'Vinilo quitado.' : `${fuera.length} vinilos quitados.`, 'Deshacer', () => {
    estado.discos = [...estado.discos, ...fuera.filter((d) => !estado.discos.includes(d))]; guardar(); pintar();
  });
}

function anadir() {
  const d = Object.assign(abierta, { id: crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`, alta: Date.now() });
  estado.discos.push(d);
  if (!guardar()) { estado.discos.pop(); return; }
  navigator.storage?.persist?.().catch(() => {});
  recien = d.id; filtros = { ...SIN_FILTROS }; estado.orden = 'alta'; $('buscar').value = '';
  ir('coleccion'); hoja.close(); pintar(); scrollTo(0, 0);
  avisar('Añadido a tu colección.', 'Escanear otro', () => ir('escanear'));
}

/* ---------- Búsqueda en Discogs ---------- */
async function buscar(promesa, que) {
  const n = abrir(cabecera('Buscando en Discogs…') + `<p class="nota">${esc(que)}</p>`);
  try {
    const r = await promesa();
    if (n !== pedido) return;
    resultados = r; preparadas.clear();
    if (!r.length) abrir(cabecera('No lo encuentro') + `<p class="nota">Discogs no tiene ningún vinilo con «${esc(que)}». Prueba a buscarlo por artista y título.</p><div class="acciones"><button class="boton ancho" data-accion="escribir">Escribir el nombre</button></div>`);
    else if (r.length === 1) elegir(r[0].discogsId);
    else { verResultados(); r.slice(0, 4).forEach((x) => preparar(x.discogsId)); }
  } catch (e) { if (n === pedido) fallo(e); }
}
function verResultados() {
  abrir(cabecera('¿Cuál es el tuyo?') + `<p class="nota">Hay ${resultados.length} ediciones. Fíjate en el color del disco, el país y el año.</p><ul class="lista">${resultados.map((d) => `<li><button class="fila" data-resultado="${Number(d.discogsId)}">${funda(d)}
    <span class="datos"><strong>${esc(d.titulo)}</strong><em>${esc(d.artista)}</em>${d.vinilo.seguro ? lineaColor(d) : '<span class="color">Color sin indicar</span>'}<em>${esc([medida(d), d.anio, d.pais, d.catno].filter(Boolean).join(', '))}</em>${estado.discos.some((x) => x.discogsId === d.discogsId) ? '<span class="color tengo">Ya lo tienes</span>' : ''}</span></button></li>`).join('')}</ul>`);
}
// Lee la ficha y busca su etiqueta por adelantado, para que al tocar una edición ya esté lista.
const preparadas = new Map();
function preparar(id) {
  if (!preparadas.has(id)) {
    const p = D.leerFicha(id, estado.clave).then((f) => { etiquetaDeDiscogs(f); return f; });
    preparadas.set(id, p);
    p.catch(() => preparadas.delete(id));
  }
  return preparadas.get(id);
}
async function elegir(id) {
  const n = abrir(cabecera('Abriendo la ficha…'));
  try {
    const ficha = structuredClone(await preparar(id));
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
  <p class="nota">Datos ofrecidos por <a href="https://www.discogs.com" target="_blank" rel="noopener">Discogs</a>. Esta aplicación usa la API de Discogs, pero no está afiliada, patrocinada ni respaldada por Discogs. Para reconocer la etiqueta, las fotos de Discogs pasan por el servicio images.weserv.nl. Otras salen de <a href="https://musicbrainz.org" target="_blank" rel="noopener">MusicBrainz</a> y Cover Art Archive.</p>`);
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
      ponerPrecio(d, await D.leerFicha(d.discogsId, estado.clave));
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
  const e = d.etiqueta, vale = e && typeof e.url === 'string' && e.url.startsWith('https://') && [e.x, e.y, e.r, e.a].every((n) => num(n) != null && n > 0);
  return {
    id: String(d.id), discogsId: Number(d.discogsId) || 0, titulo: String(d.titulo), artista: String(txt(d.artista)), anio: txt(d.anio), pais: txt(d.pais), sello: txt(d.sello), catno: txt(d.catno),
    generos: textos(d.generos), portada: String(d.portada || '').startsWith('https://') ? d.portada : '', precio: num(d.precio), precioAntes: num(d.precioAntes), pagado: num(d.pagado), visto: num(d.visto), copias: num(d.copias), codigo: String(txt(d.codigo)),
    ...(vale ? { etiqueta: { url: e.url, x: e.x, y: e.y, r: e.r, a: e.a, ...(e.entera && { entera: true }), ...(e.otra && { otra: true, de: String(txt(e.de)) }) } } : {}), alta: num(d.alta) || Date.now(),
    pistas: (Array.isArray(d.pistas) ? d.pistas : []).map((p) => ({ n: txt(p?.n), t: txt(p?.t), d: txt(p?.d) })),
    vinilo: { colores, patron, seguro: !!v.seguro, claro: !!v.claro, ...(num(v.tamano) >= 5 && v.tamano <= 16 && { tamano: v.tamano }), ediciones: textos(v.ediciones), nombre: D.nombreVinilo(colores, patron) },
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
  cerrar: () => hoja.close(), limpiar: () => { filtros = { ...SIN_FILTROS }; $('buscar').value = ''; pintar(); },
  escanear: () => ir('escanear'), ejemplos: cargarEjemplos, ajustes: verAjustes, anadir, volver: verResultados,
  borrar: () => quitar([abierta]), escribir: () => { cambiarModo('texto'); hoja.close(); $('texto').focus(); },
  precios: actualizarPrecios, exportar, hojear, rentabilidad: verRentabilidad, filtros: verFiltros, editar: verEditar, etiquetas: verEtiquetas,
  ficha: () => { if (guardarPagado()) verFicha(abierta); },
  soloColor: () => { filtros.tipo = filtros.tipo === 'color' ? '' : 'color'; pintar(); },
  sinFiltros: () => { filtros = { ...SIN_FILTROS }; pintar(); hoja.close(); },
  seleccionar: () => { eligiendo = eligiendo ? null : new Set(); pintar(); },
  quitarElegidos: () => quitar(estado.discos.filter((d) => eligiendo.has(d.id))),
  enDiscogs: () => porTexto($('buscar').value.trim()),
  separar: (b) => b.setAttribute('aria-expanded', String(b.getAttribute('aria-expanded') !== 'true')),
  sinEtiqueta: () => { abierta.etiqueta = null; abierta.busca = 3; guardar(); verFicha(abierta); },
  otraVez: () => { delete abierta.etiqueta; delete abierta.busca; guardar(); verFicha(abierta); },
};
function guardarPagado() {
  const t = $('pagado').value.trim().replace(/[€\s]/g, ''), n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
  if (t && !(n >= 0 && n < 1e6)) { decir('msg-pagado', 'Escribe solo el número, por ejemplo 24,90.', 'mal'); $('pagado').focus(); return false; }
  abierta.pagado = t ? n : null; guardar(); pintar();
  return true;
}
const porTexto = (q) => (estado.clave ? buscar(() => D.buscarPorTexto(q, estado.clave), q) : pedirClave());
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const { accion, vista: v, modo: m, campo, valor, foto, disco, resultado, color } = b.dataset;
  // Al salir de Editar por cualquier botón se guarda lo que se pagó.
  if ($('pagado') && ['etiquetas', 'borrar'].includes(accion)) guardarPagado();
  if (accion) ACCIONES[accion](b);
  else if (v) ir(v);
  else if (m) cambiarModo(m);
  else if (campo) { filtros[campo] = String(filtros[campo]) === valor ? SIN_FILTROS[campo] : campo === 'especial' ? true : valor; pintar(); verFiltros(); }
  else if (foto) ajustarEtiqueta(abierta.fotos[foto]);
  else if (disco && eligiendo && !hoja.open) { if (!eligiendo.delete(disco)) eligiendo.add(disco); pintar(); $('lista').querySelector(`[data-disco="${CSS.escape(disco)}"]`)?.focus(); }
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
  if (t.id === 'pagado') guardarPagado();
  if (t.id === 'patron') cambiarVinilo(abierta.vinilo.colores, t.value);
  if (t.id === 'tamano') { abierta.vinilo.tamano = Number(t.value); guardar(); pintar(); pintarMuestra(); }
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
    if (q) porTexto(q);
  }
  if (e.target.id === 'form-clave') {
    const clave = $('clave').value.trim();
    decir('msg-clave', 'Comprobando…');
    try { await D.comprobarClave(clave); estado.clave = clave; guardar(); if ($('clave')) $('clave').value = ''; decir('msg-clave', 'Conectado. Ya puedes escanear.', 'bien'); }
    catch (err) { decir('msg-clave', err.tipo === 'clave' ? 'Discogs no reconoce esa clave. Cópiala otra vez entera.' : err.message, 'mal'); }
  }
});
$('buscar').addEventListener('input', pintar);
$('buscar').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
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
