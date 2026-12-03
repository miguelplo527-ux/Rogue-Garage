import { useEffect, useState } from 'react';
import { DEFAULT_COLLECTION } from '../data/collection';
import { galleryService } from '../services/galleryService';

/**
 * Items del carrusel: usa las fotos de la galería del panel admin (si existen)
 * y, si no hay ninguna, las camionetas de muestra de src/data/collection.js.
 */
export function useCollectionItems() {
  const [items, setItems] = useState(DEFAULT_COLLECTION);

  useEffect(() => {
    let alive = true;
    galleryService
      .getActive(12)
      .then((rows) => {
        if (!alive || !rows.length) return;
        setItems(
          rows.map((r) => ({
            id: r.id,
            name: r.vehicle || r.caption || 'Camioneta',
            caption: r.vehicle ? r.caption || '' : '',
            image: r.image_url,
          }))
        );
      })
      .catch(() => {}); // sin tabla/fotos: se quedan las de muestra
    return () => { alive = false; };
  }, []);

  return items;
}
