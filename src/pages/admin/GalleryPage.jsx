import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Swal from 'sweetalert2'; // ✅ Importamos SweetAlert2
import { galleryService } from '../../services/galleryService';

const cleanImageUrl = (raw) => {
  const url = (raw || '').trim();
  if (!/^https:\/\/\S+$/i.test(url)) return null;
  if (url.includes('res.cloudinary.com') && url.includes('/upload/') && !/\/upload\/[a-z]{1,3}_/i.test(url)) {
    return url.replace('/upload/', '/upload/w_1200,q_auto:best,f_auto/');
  }
  return url;
};

const box = { background: '#1d2430', border: '1px solid #4b576b', borderRadius: 10, padding: '1.25rem' };
const input = { width: '100%', padding: '0.8rem', background: '#10141b', border: '1px solid #4b576b', color: '#fff', borderRadius: 6 };

export default function GalleryPage() {
  const [photos, setPhotos] = useState([]);
  const [vehicle, setVehicle] = useState('');
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const [imageUrl, setImageUrl] = useState('');

  const [heroBefore, setHeroBefore] = useState('');
  const [heroAfter, setHeroAfter] = useState('');
  const [urlBefore, setUrlBefore] = useState('');
  const [urlAfter, setUrlAfter] = useState('');

  useEffect(() => {
    galleryService.getAll().then(setPhotos).catch((e) => { console.error(e); toast.error('No se pudo cargar la galería'); });
    setHeroBefore(localStorage.getItem('rg_hero_before_image') || '/images/hero-suv.svg');
    setHeroAfter(localStorage.getItem('rg_hero_after_image') || '/images/hero-suv.svg');
  }, []);

  const upload = async (e) => {
    e.preventDefault();
    const url = cleanImageUrl(imageUrl);
    if (!url) return toast.error('Pega el enlace de Cloudinary (debe empezar con https://)');
    setBusy(true);
    try {
      await galleryService.create({ image_url: url, caption: caption.trim(), vehicle: vehicle.trim() });
      toast.success('Foto agregada al carrusel');
      setVehicle(''); setCaption(''); setImageUrl('');
      galleryService.getAll().then(setPhotos);
    } catch (err) {
      toast.error(err.message || 'No se pudo agregar la foto');
    } finally {
      setBusy(false);
    }
  };

  // ✅ SWEETALERT 2 PARA ELIMINAR FOTO DEL CARRUSEL
  const remove = async (id) => {
    const result = await Swal.fire({
      title: '¿Quitar esta foto?',
      text: 'Esta acción la eliminará del carrusel de inicio de forma permanente.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#c8a874', // Color dorado
      cancelButtonColor: '#e5484d',  // Color rojo
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar',
      background: '#1d2430', // Fondo oscuro
      color: '#fff'          // Letras blancas
    });

    if (result.isConfirmed) {
      try { 
        await galleryService.remove(id); 
        toast.success('Foto eliminada'); 
        galleryService.getAll().then(setPhotos); 
      } catch { 
        toast.error('No se pudo eliminar'); 
      }
    }
  };

  const saveHeroImages = () => {
    const urlB = cleanImageUrl(urlBefore);
    const urlA = cleanImageUrl(urlAfter);
    if (!urlB && !urlA) return toast.error('Pega al menos un enlace válido');
    
    if (urlB) {
      localStorage.setItem('rg_hero_before_image', urlB);
      setHeroBefore(urlB);
      setUrlBefore('');
    }
    if (urlA) {
      localStorage.setItem('rg_hero_after_image', urlA);
      setHeroAfter(urlA);
      setUrlAfter('');
    }
    toast.success('¡Imágenes de la lupa actualizadas!');
  };

  // ✅ SWEETALERT 2 PARA RESTAURAR LAS IMÁGENES DE LA LUPA
  const resetHeroImages = async () => {
    const result = await Swal.fire({
      title: '¿Restaurar imágenes originales?',
      text: 'Las imágenes de la lupa volverán a las que vienen por defecto en la página.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#c8a874',
      cancelButtonColor: '#4b576b',
      confirmButtonText: 'Sí, restaurar',
      cancelButtonText: 'Cancelar',
      background: '#1d2430',
      color: '#fff'
    });

    if (result.isConfirmed) {
      localStorage.removeItem('rg_hero_before_image');
      localStorage.removeItem('rg_hero_after_image');
      setHeroBefore('/images/hero-suv.svg');
      setHeroAfter('/images/hero-suv.svg');
      toast.success('Imágenes originales restauradas');
    }
  };

  return (
    <div>
      <h1 style={{ color: '#fff', marginBottom: '0.5rem' }}>Galería y Portada</h1>
      <p style={{ color: '#aab2c0', marginBottom: '1.5rem' }}>Administra las fotos del carrusel y las imágenes de la lupa (Inicio).</p>

      {/* SECCIÓN 1: IMÁGENES DE LA LUPA */}
      <div style={{ ...box, border: '1px solid #c8a874', marginBottom: '2rem', maxWidth: '700px' }}>
        <h2 style={{ color: '#c8a874', marginTop: 0, fontSize: '1.2rem', marginBottom: '1rem' }}>Imágenes de la Lupa (Antes y Después)</h2>
        <p style={{ color: '#aab2c0', fontSize: '0.9rem', marginBottom: '1rem' }}>Sube el carro original (Antes) y el carro modificado (Después).</p>
        
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
          <div>
            <p style={{ color: '#fff', fontWeight: 'bold', marginBottom: '0.5rem' }}>1. Antes (Carro Original)</p>
            <img src={heroBefore} alt="Antes" style={{ width: '100%', height: 120, objectFit: 'cover', borderRadius: 8, border: '1px solid #4b576b', background: '#10141b', marginBottom: '0.5rem' }} />
            <input type="url" placeholder="URL del carro original..." value={urlBefore} onChange={(e) => setUrlBefore(e.target.value)} style={{ ...input, marginBottom: '0.5rem' }} />
          </div>
          <div>
            <p style={{ color: '#fff', fontWeight: 'bold', marginBottom: '0.5rem' }}>2. Después (Carro Modificado)</p>
            <img src={heroAfter} alt="Después" style={{ width: '100%', height: 120, objectFit: 'cover', borderRadius: 8, border: '1px solid #4b576b', background: '#10141b', marginBottom: '0.5rem' }} />
            <input type="url" placeholder="URL del carro modificado..." value={urlAfter} onChange={(e) => setUrlAfter(e.target.value)} style={{ ...input, marginBottom: '0.5rem' }} />
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', marginTop: '1rem' }}>
          <button onClick={saveHeroImages} style={{ flex: 1, padding: '0.8rem', background: '#c8a874', color: '#1a1408', fontWeight: 'bold', border: 'none', borderRadius: 6, cursor: 'pointer' }}>
            Guardar Ambas Imágenes
          </button>
          <button onClick={resetHeroImages} style={{ padding: '0.8rem', background: 'transparent', color: '#aab2c0', border: '1px solid #4b576b', borderRadius: 6, cursor: 'pointer' }}>
            Restaurar Originales
          </button>
        </div>
      </div>

      {/* SECCIÓN 2: GALERÍA DEL CARRUSEL */}
      <h2 style={{ color: '#fff', fontSize: '1.2rem', marginBottom: '1rem' }}>Fotos del Carrusel (Colección)</h2>
      <form onSubmit={upload} style={{ ...box, display: 'grid', gap: '1rem', maxWidth: 560, marginBottom: '2rem' }}>
        <input type="url" placeholder="URL de la foto (Cloudinary: https://res.cloudinary.com/...)" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} style={input} />
        {cleanImageUrl(imageUrl) && (
          <img src={cleanImageUrl(imageUrl)} alt="Vista previa" style={{ width: 120, height: 120, objectFit: 'cover', borderRadius: 8, border: '2px solid #4caf50' }} />
        )}
        <input placeholder="Vehículo (Ej: Toyota TXL)" value={vehicle} onChange={(e) => setVehicle(e.target.value)} style={input} />
        <input placeholder="Descripción corta (opcional)" value={caption} onChange={(e) => setCaption(e.target.value)} style={input} />
        <button type="submit" disabled={busy} style={{ padding: '0.9rem', background: '#1d2430', color: '#c8a874', fontWeight: 'bold', border: '1px solid #c8a874', borderRadius: 6, cursor: 'pointer' }}>
          {busy ? 'Guardando...' : 'Agregar foto al carrusel'}
        </button>
      </form>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '1rem' }}>
        {photos.map((p) => (
          <div key={p.id} style={box}>
            <img src={p.image_url} alt={p.caption || 'Foto'} style={{ width: '100%', height: 130, objectFit: 'cover', borderRadius: 6 }} />
            <p style={{ color: '#fff', margin: '0.5rem 0 0', fontWeight: 600 }}>{p.vehicle || 'Sin título'}</p>
            <p style={{ color: '#aab2c0', fontSize: '0.85rem' }}>{p.caption}</p>
            <button onClick={() => remove(p.id)} style={{ marginTop: 8, background: 'none', border: 'none', color: '#ef6b6f', cursor: 'pointer', fontWeight: 600 }}>Quitar</button>
          </div>
        ))}
        {photos.length === 0 && <p style={{ color: '#aab2c0' }}>Aún no hay fotos en el carrusel.</p>}
      </div>
    </div>
  );
}