# Surco: tu colección de vinilos

App web para el móvil con dos pestañas: **Colección** y **Escanear**.

## Antes de escanear: la clave de Discogs
1. Crea una cuenta gratuita en discogs.com, si no la tienes.
2. Entra en https://www.discogs.com/settings/developers y pulsa **Generate new token**.
3. En la app, abre Ajustes (botón de arriba a la derecha), pega la clave y guárdala.

La clave se queda en tu aparato. No la escribas en ningún archivo ni la subas a GitHub.

## Cómo se usa
- **Escanear:** apunta al código de barras de la funda. Si hay varias ediciones con el mismo código, elige la tuya por color, país y año.
- **Escribir:** para discos sin código de barras. Busca por artista y título, o por número de catálogo.
- **Color:** sale de Discogs. Si no lo indica, el vinilo aparece como negro. Se cambia en su ficha.
- **Precio:** es el más bajo en venta en Discogs, no una tasación.
- **Copia de seguridad:** la colección vive solo en el aparato donde la creas. Guarda copias desde Ajustes.

## Instalarla en el iPhone
La cámara en directo solo funciona si la app está publicada en una dirección segura (https).
Con la dirección abierta en Safari: Compartir → Añadir a pantalla de inicio.

## Archivos
- `index.html`, `styles.css`: pantallas y diseño
- `app.js`: colección, fichas y ajustes
- `discogs.js`: conexión con Discogs y lectura del color
- `disco.js`: dibujo de los vinilos
- `escaner.js`: cámara y código de barras
- `sw.js`: permite abrirla sin internet
- `lib/`: lector de códigos zxing-wasm 3.1.9 (licencia MIT)
