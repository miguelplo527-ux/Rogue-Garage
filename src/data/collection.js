/**
 * Colección que se muestra en el carrusel del inicio.
 *
 * Por ahora son ilustraciones de camionetas de alta gama de muestra.
 * Para usar tus propias imágenes tienes DOS formas:
 *
 *  1) Sin tocar código (recomendado): panel admin → "Galería" → sube una foto o pega la URL de una imagen.
 *     Si hay fotos en la galería, el carrusel usa SOLO esas y estas de muestra dejan de verse.
 *
 *  2) Editando este archivo: cambia `image` por una URL (https://...) o por un archivo
 *     que guardes en la carpeta public/images/coleccion/ (ej. '/images/coleccion/mi-foto.jpg').
 *
 * Consejo: usa fotos horizontales (proporción 3:2 aprox.) con la camioneta centrada.
 * Mínimo recomendado: 6 imágenes (si hay menos, se repiten para que el carrusel no tenga huecos).
 */
export const DEFAULT_COLLECTION = [
  { id: 'txl', name: 'Toyota TXL', caption: 'Bodykit y rines en acabado champagne', image: '/images/coleccion/txl.svg' },
  { id: 'land-cruiser', name: 'Land Cruiser', caption: 'Estribos y protectores', image: '/images/coleccion/land-cruiser.svg' },
  { id: 'lexus', name: 'Lexus LX', caption: 'Iluminación y detalles cromados', image: '/images/coleccion/lexus.svg' },
  { id: 'hilux', name: 'Hilux GR', caption: 'Tuning y escape deportivo', image: '/images/coleccion/hilux.svg' },
  { id: 'LC300', name: 'LC300', caption: 'Accesorios para todo terreno premium', image: '/images/coleccion/LC300.svg' },
  { id: 'Corvette', name: 'Corvette', caption: 'Body kit y llaveros con logo', image: '/images/coleccion/corvette.svg' },
];
