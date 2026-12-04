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

  const load = () => galleryService.getAll().then(setPhotos).catch((e) => { console.error(e); toast.error('No se pudo cargar la galería (¿ejecutaste el SQL?)'); });
  useEffect(() => { load(); }, []);

  const upload = async (e) => {
    e.preventDefault();
    const url = cleanImageUrl(imageUrl);
    if (!url) return toast.error('Pega el enlace de Cloudinary (debe empezar con https://)');
    setBusy(true);
    try {
      await galleryService.create({ image_url: url, caption: caption.trim(), vehicle: vehicle.trim() });
      toast.success('Foto agregada al carrusel');
      setVehicle(''); setCaption(''); setImageUrl('');
      load();
    } catch (err) {
      toast.error(err.message || 'No se pudo agregar la foto');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id) => {
    if (!window.confirm('¿Quitar esta foto del carrusel?')) return;
    try { await galleryService.remove(id); toast.success('Foto eliminada'); load(); } catch { toast.error('No se pudo eliminar'); }
  };

  // ✅ NUEVA FUNCIÓN PARA GUARDAR LA IMAGEN DEL CARRO
  const setAsHeroImage = (url) => {
    localStorage.setItem('rg_hero_car_image', url);
    toast.success('¡Imagen del carro en el Inicio actualizada!');
  };

  return (
    <div>
      <h1 style={{ color: '#fff', marginBottom: '0.5rem' }}>Galería de clientes</h1>
      <p style={{ color: '#aab2c0', marginBottom: '1.5rem' }}>Estas fotos aparecen en el carrusel de la página de inicio.</p>

      <form onSubmit={upload} style={{ ...box, display: 'grid', gap: '1rem', maxWidth: 560, marginBottom: '2rem' }}>
        <input type="url" placeholder="URL de la foto (Cloudinary: https://res.cloudinary.com/...)" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} style={input} aria-label="URL de la foto" />
        {cleanImageUrl(imageUrl) && (
          <img src={cleanImageUrl(imageUrl)} alt="Vista previa" onError={(e) => { e.currentTarget.style.display = 'none'; }} onLoad={(e) => { e.currentTarget.style.display = 'block'; }} style={{ width: 120, height: 120, objectFit: 'cover', borderRadius: 8, border: '2px solid #4caf50' }} />
        )}
        <input placeholder="Vehículo (Ej: Toyota TXL)" value={vehicle} onChange={(e) => setVehicle(e.target.value)} style={input} />
        <input placeholder="Descripción corta (opcional)" value={caption} onChange={(e) => setCaption(e.target.value)} style={input} />
        <button type="submit" disabled={busy} style={{ padding: '0.9rem', background: '#c8a874', color: '#1a1408', fontWeight: 'bold', border: 'none', borderRadius: 6, cursor: 'pointer' }}>
          {busy ? 'Guardando...' : 'Agregar foto'}
        </button>
      </form>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '1rem' }}>
        {photos.map((p) => (
          <div key={p.id} style={box}>
            <img src={p.image_url} alt={p.caption || 'Foto de cliente'} style={{ width: '100%', height: 130, objectFit: 'cover', borderRadius: 6 }} />
            <p style={{ color: '#fff', margin: '0.5rem 0 0', fontWeight: 600 }}>{p.vehicle || 'Sin título'}</p>
            <p style={{ color: '#aab2c0', fontSize: '0.85rem' }}>{p.caption}</p>
            
            {/* ✅ NUEVO BOTÓN PARA ELEGIR EL CARRO DEL INICIO */}
            <button 
              onClick={() => setAsHeroImage(p.image_url)} 
              style={{ marginTop: 8, background: '#c8a874', border: 'none', padding: '6px 10px', borderRadius: '4px', color: '#1a1408', cursor: 'pointer', fontWeight: 'bold', fontSize: '0.8rem', width: '100%', marginBottom: '4px' }}>
              Usar como Carro del Inicio
            </button>

            <button onClick={() => remove(p.id)} style={{ background: 'none', border: 'none', color: '#ef6b6f', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem' }}>
              Quitar
            </button>
          </div>
        ))}
        {photos.length === 0 && <p style={{ color: '#aab2c0' }}>Aún no hay fotos. Agrega la primera.</p>}
      </div>
    </div>
  );
}