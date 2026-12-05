import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { galleryService } from '../../services/galleryService';

// Acepta solo URLs https. Si es de Cloudinary, agrega f_auto,q_auto para que pese menos.
const cleanImageUrl = (raw) => {
  const url = (raw || '').trim();
  if (!/^https:\/\/\S+$/i.test(url)) return null;
  if (url.includes('res.cloudinary.com') && url.includes('/upload/') && !/\/upload\/[a-z]{1,3}_/i.test(url)) {
    return url.replace('/upload/', '/upload/f_auto,q_auto/');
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

  // Estados para la imagen principal del carro (Lupa)
  const [heroImage, setHeroImage] = useState('');
  const [heroUrl, setHeroUrl] = useState('');

  useEffect(() => {
    // Cargar galería normal
    galleryService.getAll().then(setPhotos).catch((e) => { console.error(e); toast.error('No se pudo cargar la galería'); });
    // Cargar imagen actual del hero desde localStorage
    setHeroImage(localStorage.getItem('rg_hero_car_image') || '/images/hero-suv.svg');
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

  const remove = async (id) => {
    if (!window.confirm('¿Quitar esta foto del carrusel?')) return;
    try { await galleryService.remove(id); toast.success('Foto eliminada'); galleryService.getAll().then(setPhotos); } catch { toast.error('No se pudo eliminar'); }
  };

  // Guardar la nueva foto de la lupa
  const saveHeroImage = () => {
    const url = cleanImageUrl(heroUrl);
    if (!url) return toast.error('Pega un enlace válido de Cloudinary (https://)');
    localStorage.setItem('rg_hero_car_image', url);
    setHeroImage(url);
    setHeroUrl('');
    toast.success('¡Imagen principal de la camioneta actualizada!');
  };

  // Restaurar la original
  const resetHeroImage = () => {
    localStorage.removeItem('rg_hero_car_image');
    setHeroImage('/images/hero-suv.svg');
    toast.success('Imagen original restaurada');
  };

  return (
    <div>
      <h1 style={{ color: '#fff', marginBottom: '0.5rem' }}>Galería y Portada</h1>
      <p style={{ color: '#aab2c0', marginBottom: '1.5rem' }}>Administra las fotos del carrusel y la imagen principal de la lupa (Inicio).</p>

      {/* ✅ SECCIÓN 1: IMAGEN DE LA LUPA (CARRO PRINCIPAL) */}
      <div style={{ ...box, border: '1px solid #c8a874', marginBottom: '2rem', maxWidth: '600px' }}>
        <h2 style={{ color: '#c8a874', marginTop: 0, fontSize: '1.2rem', marginBottom: '1rem' }}>Imagen Principal (Lupa del Inicio)</h2>
        <p style={{ color: '#aab2c0', fontSize: '0.9rem', marginBottom: '1rem' }}>
          Esta es la imagen que aparece dentro de la lupa interactiva en la página de inicio. Debe ser una foto o render de la camioneta modificada.
        </p>
        
        <div style={{ display: 'flex', gap: '1rem', alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <img src={heroImage} alt="Vista previa" style={{ width: 180, height: 120, objectFit: 'cover', borderRadius: 8, border: '1px solid #4b576b', background: '#10141b' }} />
          
          <div style={{ flex: 1, minWidth: '280px' }}>
            <input 
              type="url" 
              placeholder="URL de la nueva camioneta (https://...)" 
              value={heroUrl} 
              onChange={(e) => setHeroUrl(e.target.value)} 
              style={{ ...input, marginBottom: '0.5rem' }} 
            />
            <div style={{ display: 'flex', gap: '8px' }}>
              <button onClick={saveHeroImage} style={{ flex: 1, padding: '0.6rem', background: '#c8a874', color: '#1a1408', fontWeight: 'bold', border: 'none', borderRadius: 6, cursor: 'pointer' }}>
                Actualizar Camioneta
              </button>
              <button onClick={resetHeroImage} style={{ padding: '0.6rem', background: 'transparent', color: '#aab2c0', border: '1px solid #4b576b', borderRadius: 6, cursor: 'pointer' }}>
                Restaurar Original
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ✅ SECCIÓN 2: GALERÍA DEL CARRUSEL */}
      <h2 style={{ color: '#fff', fontSize: '1.2rem', marginBottom: '1rem' }}>Fotos del Carrusel (Colección)</h2>
      <form onSubmit={upload} style={{ ...box, display: 'grid', gap: '1rem', maxWidth: 560, marginBottom: '2rem' }}>
        <input type="url" placeholder="URL de la foto (Cloudinary: https://res.cloudinary.com/...)" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} style={input} aria-label="URL de la foto" />
        {cleanImageUrl(imageUrl) && (
          <img src={cleanImageUrl(imageUrl)} alt="Vista previa" onError={(e) => { e.currentTarget.style.display = 'none'; }} onLoad={(e) => { e.currentTarget.style.display = 'block'; }} style={{ width: 120, height: 120, objectFit: 'cover', borderRadius: 8, border: '2px solid #4caf50' }} />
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
            <img src={p.image_url} alt={p.caption || 'Foto de cliente'} style={{ width: '100%', height: 130, objectFit: 'cover', borderRadius: 6 }} />
            <p style={{ color: '#fff', margin: '0.5rem 0 0', fontWeight: 600 }}>{p.vehicle || 'Sin título'}</p>
            <p style={{ color: '#aab2c0', fontSize: '0.85rem' }}>{p.caption}</p>
            <button onClick={() => remove(p.id)} style={{ marginTop: 8, background: 'none', border: 'none', color: '#ef6b6f', cursor: 'pointer', fontWeight: 600 }}>Quitar</button>
          </div>
        ))}
        {photos.length === 0 && <p style={{ color: '#aab2c0' }}>Aún no hay fotos en el carrusel. Agrega la primera.</p>}
      </div>
    </div>
  );
}