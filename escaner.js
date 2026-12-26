// Cámara y lectura de códigos de barras (librería zxing-wasm, incluida en lib/).
let preparado;
function preparar() {
  preparado ||= Promise.resolve(window.ZXingWASM.prepareZXingModule({
    overrides: { locateFile: (archivo, prefijo) => (archivo.endsWith('.wasm') ? new URL('lib/zxing_reader.wasm', document.baseURI).href : prefijo + archivo) },
    fireImmediately: true,
  })).catch((e) => { preparado = null; throw e; });
  return preparado;
}

const opciones = { formats: ['EAN13', 'UPCA', 'UPCE', 'EAN8'], tryHarder: true, tryRotate: true, maxNumberOfSymbols: 1 };

async function leer(datos) {
  await preparar();
  const [r] = await window.ZXingWASM.readBarcodes(datos, opciones);
  return r?.isValid ? r.text.replace(/\D/g, '') : '';
}

const lienzo = document.createElement('canvas');
function recortar(fuente, x, y, w, h, maximo) {
  const escala = Math.min(1, maximo / Math.max(w, h));
  lienzo.width = Math.max(1, Math.round(w * escala));
  lienzo.height = Math.max(1, Math.round(h * escala));
  const ctx = lienzo.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(fuente, x, y, w, h, 0, 0, lienzo.width, lienzo.height);
  return ctx.getImageData(0, 0, lienzo.width, lienzo.height);
}

export async function leerFoto(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    for (const tam of [1600, 2600, 900]) {
      const codigo = await leer(recortar(img, 0, 0, img.naturalWidth, img.naturalHeight, tam));
      if (codigo) return codigo;
    }
    return '';
  } finally { URL.revokeObjectURL(url); }
}

let flujo = null, turno = 0;

export function parar(video) {
  turno++;
  flujo?.getTracks().forEach((t) => t.stop());
  flujo = null;
  video.srcObject = null;
}

export const hayLinterna = () => !!flujo?.getVideoTracks()[0]?.getCapabilities?.().torch;
export const linterna = (encendida) => flujo?.getVideoTracks()[0]?.applyConstraints({ advanced: [{ torch: encendida }] });

export async function iniciar(video, marco, alLeer) {
  parar(video);
  const mio = turno;
  const nuevo = await navigator.mediaDevices.getUserMedia({
    audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
  });
  if (mio !== turno) { nuevo.getTracks().forEach((t) => t.stop()); return false; }
  flujo = nuevo;
  video.srcObject = nuevo;
  await Promise.all([video.play().catch(() => {}), preparar()]);
  if (mio !== turno) return false;

  let anterior = '';
  (async () => {
    while (mio === turno) {
      if (video.videoWidth) {
        // Pasa el recuadro de la pantalla a píxeles de la cámara (el vídeo se muestra recortado).
        const v = video.getBoundingClientRect(), m = marco.getBoundingClientRect();
        const k = Math.max(v.width / video.videoWidth, v.height / video.videoHeight);
        const x0 = (video.videoWidth - v.width / k) / 2, y0 = (video.videoHeight - v.height / k) / 2;
        const extra = 24;
        const x = Math.max(0, x0 + (m.left - v.left - extra) / k), y = Math.max(0, y0 + (m.top - v.top - extra) / k);
        const w = Math.min(video.videoWidth - x, (m.width + extra * 2) / k), h = Math.min(video.videoHeight - y, (m.height + extra * 2) / k);
        try {
          const codigo = await leer(recortar(video, x, y, w, h, 1100));
          if (mio !== turno) return;
          // Dos lecturas iguales seguidas evitan códigos mal leídos.
          if (codigo && codigo === anterior) { alLeer(codigo); return; }
          if (codigo) anterior = codigo;
        } catch { /* un fotograma ilegible no detiene la lectura */ }
      }
      await new Promise((r) => setTimeout(r, 140));
    }
  })();
  return true;
}
