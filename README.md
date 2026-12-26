# Surco: tu colección de vinilos

App web para el móvil con dos partes: **Colección** y **Escanear** (el botón redondo de la cámara).

## Antes de escanear: la clave de Discogs
1. Crea una cuenta gratuita en discogs.com, si no la tienes.
2. Entra en https://www.discogs.com/settings/developers y pulsa **Generate new token**.
3. En la app, abre Ajustes (abajo a la derecha), pega la clave y guárdala.

La clave se queda en tu aparato. No la escribas en ningún archivo ni la subas a GitHub.

## Cómo se usa
- **Escanear:** apunta al código de barras de la funda. Si hay varias ediciones con el mismo código, elige la tuya por color, país y año.
- **Escribir:** para discos sin código de barras. Busca por artista y título, o por número de catálogo.
- **Color:** sale de Discogs. Si no lo indica, el vinilo aparece como negro. Se cambia en su ficha.
- **Tamaño:** distingue los LP de 12 pulgadas, los de 10 y los singles de 7, que se dibujan con la etiqueta más grande. También sale de Discogs y se cambia en Editar.
- **Ver el disco:** en la ficha asoma detrás de la portada. Al tocarlo se ponen lado a lado, y al volver a tocar se juntan.
- **Precio:** es el más bajo en venta en Discogs, no una tasación. Al abrir un disco se actualiza si tiene más de 12 horas.
- **Rentabilidad:** en la ficha, toca Editar y escribe lo que pagaste.
- **Etiqueta del disco:** la app la busca sola entre las fotos de Discogs (las lee a través de images.weserv.nl, porque Discogs no permite hacerlo directamente), después entre las de otras versiones del mismo disco (hasta 12, primero las del mismo sello y año) y, si no hay ninguna, en MusicBrainz y Cover Art Archive. Si no la encuentra usa la portada, y en Editar puedes elegir una foto de Discogs y encajarla.
- **Quitar varios:** toca Seleccionar en la colección.
- **Copia de seguridad:** la colección vive solo en el aparato donde la creas. Guarda copias desde Ajustes.

## Instalarla en el iPhone
La cámara en directo solo funciona si la app está publicada en una dirección segura (https).
Con la dirección abierta en Safari: Compartir → Añadir a pantalla de inicio.

## Archivos
- `index.html`, `styles.css`: pantallas y diseño
- `app.js`: colección, fichas y ajustes
- `discogs.js`: conexión con Discogs y lectura del color
- `disco.js`: dibujo de los vinilos
- `etiqueta.js`: busca y recorta la foto de la etiqueta
- `escaner.js`: cámara y código de barras
- `sw.js`: permite abrirla sin internet
- `lib/`: lector de códigos zxing-wasm 3.1.9 (licencia MIT)
