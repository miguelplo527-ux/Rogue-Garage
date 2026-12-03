import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { productsService } from '../../services/productsService';
import { supabase } from '../../services/supabaseClient';
import { CATEGORIES, BRANDS } from '../../utils/constants';

const cleanImageUrl = (raw) => {
  const url = (raw || '').trim();
  if (!/^https:\/\/\S+$/i.test(url)) return null;
  if (
    url.includes('res.cloudinary.com') &&
    url.includes('/upload/') &&
    !/\/upload\/[a-z]{1,3}_/i.test(url)
  ) {
    return url.replace('/upload/', '/upload/f_auto,q_auto/');
  }
  return url;
};

export function ProductForm({ productToEdit, initialData, onClose, onCancel, onSuccess, onSubmit }) {
  const targetProduct = productToEdit ?? initialData ?? null;
  const isEditing = !!targetProduct?.id;

  const [form, setForm] = useState({
    sku: targetProduct?.sku || '',
    name: targetProduct?.name || '',
    description: targetProduct?.description || '',
    sale_price: targetProduct?.sale_price ?? '',
    cost_price: targetProduct?.cost_price ?? 0,
    stock: targetProduct?.stock ?? 0,
    min_stock: targetProduct?.min_stock ?? 3,
    vehicle_model: targetProduct?.vehicle_model || '',
    brand: targetProduct?.brand || 'Genérico',
    category: targetProduct?.category || CATEGORIES[0],
  });

  const [image_url, setImageUrl] = useState(targetProduct?.image_url || '');
  const [urlInput, setUrlInput] = useState('');
  const [saving, setSaving] = useState(false);

  const update = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    const url = cleanImageUrl(urlInput);
    if (!url) return;
    const t = setTimeout(() => {
      setImageUrl(url);
      setUrlInput('');
    }, 400);
    return () => clearTimeout(t);
  }, [urlInput]);

  const handleClose = () => {
    if (typeof onClose === 'function') onClose();
    if (typeof onCancel === 'function') onCancel();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const { data: catData } = await supabase
        .from('categories')
        .select('id')
        .eq('name', form.category)
        .maybeSingle();

      const cleanSku = form.sku.trim();
      const payload = {
        sku: cleanSku ? cleanSku : null,
        name: form.name.trim(),
        description: form.description.trim(),
        vehicle_model: form.vehicle_model.trim(),
        brand: form.brand || 'Genérico',
        category: form.category,
        category_id: catData?.id || null,
        sale_price: Number(form.sale_price) || 0,
        cost_price: Number(form.cost_price) || 0,
        min_stock: Number(form.min_stock) || 0,
        stock: isEditing ? Number(form.stock) || 0 : 0,
        image_url,
      };

      if (typeof onSubmit === 'function') {
        await onSubmit(payload);
      } else if (isEditing) {
        await productsService.update(targetProduct.id, payload);
        toast.success('Producto actualizado exitosamente');
      } else {
        await productsService.create(payload);
        toast.success('Producto creado con stock inicial 0. Registra su entrada en Compras.');
      }

      if (typeof onSuccess === 'function') {
        await onSuccess();
      }
      handleClose();
    } catch (err) {
      console.error(err);
      const msg =
        err?.code === '23505'
          ? 'Ese SKU ya está registrado en otro producto. Usa uno diferente.'
          : err?.message || 'Verifica los datos';
      toast.error('Error al guardar: ' + msg);
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = {
    padding: '0.8rem',
    background: '#10141b',
    border: '1px solid #4b576b',
    color: '#fff',
    borderRadius: '4px',
    width: '100%',
    boxSizing: 'border-box',
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999 }}>
      <form
        onSubmit={handleSubmit}
        style={{ background: '#1d2430', padding: '2rem', borderRadius: '8px', width: '100%', maxWidth: '520px', maxHeight: '90vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem', border: '1px solid #4b576b' }}
      >
        <h2 style={{ color: '#fff', margin: 0 }}>
          {isEditing ? 'Editar Producto' : 'Nuevo Producto en Catálogo'}
        </h2>

        {!isEditing && (
          <div style={{ background: 'rgba(200, 168, 116, 0.1)', border: '1px solid rgba(200, 168, 116, 0.35)', color: '#e6d2ae', padding: '0.75rem 1rem', borderRadius: '6px', fontSize: '0.85rem' }}>
            El stock inicial será <strong>0 unidades</strong>. Las entradas de mercancía y costos reales se registran desde <strong>Compras</strong>.
          </div>
        )}

        <input placeholder="SKU (Ej: BK-TXL-001)" value={form.sku} required onChange={(e) => update('sku', e.target.value)} style={inputStyle} />
        <input placeholder="Nombre del producto" value={form.name} required onChange={(e) => update('name', e.target.value)} style={inputStyle} />
        <input placeholder="Modelo de vehículo (Ej: Toyota TXL; varios separados por coma)" value={form.vehicle_model} onChange={(e) => update('vehicle_model', e.target.value)} style={inputStyle} />

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div>
            <label style={{ color: '#aab2c0', fontSize: '0.8rem', marginBottom: '5px', display: 'block' }}>Marca</label>
            <select value={form.brand} onChange={(e) => update('brand', e.target.value)} style={inputStyle}>
              {BRANDS.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
          <div>
            <label style={{ color: '#aab2c0', fontSize: '0.8rem', marginBottom: '5px', display: 'block' }}>Categoría</label>
            <select value={form.category} onChange={(e) => update('category', e.target.value)} style={inputStyle}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: isEditing ? '1fr 1fr 1fr' : '1fr 1fr', gap: '1rem' }}>
          <div>
            <label style={{ color: '#aab2c0', fontSize: '0.8rem', marginBottom: '5px', display: 'block' }}>Precio Venta (COP)</label>
            <input type="number" min="0" value={form.sale_price} required onChange={(e) => update('sale_price', e.target.value)} style={inputStyle} />
          </div>
          <div>
            <label style={{ color: '#aab2c0', fontSize: '0.8rem', marginBottom: '5px', display: 'block' }}>Alerta Stock Mínimo</label>
            <input type="number" min="0" value={form.min_stock} onChange={(e) => update('min_stock', e.target.value)} style={inputStyle} />
          </div>
          {isEditing && (
            <div>
              <label style={{ color: '#aab2c0', fontSize: '0.8rem', marginBottom: '5px', display: 'block' }}>Stock Actual</label>
              <input type="number" min="0" value={form.stock} onChange={(e) => update('stock', e.target.value)} style={inputStyle} />
            </div>
          )}
        </div>

        <div style={{ background: '#10141b', padding: '1.2rem', borderRadius: '8px', border: '1px dashed #4b576b', textAlign: 'center' }}>
          {!image_url ? (
            <>
              <label style={{ color: '#aab2c0', fontSize: '0.8rem', marginBottom: '8px', display: 'block' }}>URL de la imagen (Cloudinary)</label>
              <input
                type="url"
                placeholder="Pega aquí el enlace: https://res.cloudinary.com/..."
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                style={inputStyle}
              />
            </>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
              <img
                src={image_url}
                alt="preview"
                onError={() => { toast.error('No se pudo cargar la imagen.'); setImageUrl(''); }}
                style={{ width: '110px', height: '110px', objectFit: 'cover', borderRadius: '8px', border: '2px solid #c8a874' }}
              />
              <button type="button" onClick={() => setImageUrl('')} style={{ background: 'none', border: 'none', color: '#e5484d', cursor: 'pointer', fontSize: '0.8rem', textDecoration: 'underline' }}>
                Cambiar foto
              </button>
            </div>
          )}
        </div>

        <textarea
          placeholder="Descripción del producto"
          rows="3"
          value={form.description}
          onChange={(e) => update('description', e.target.value)}
          style={{ ...inputStyle, resize: 'vertical', minHeight: '80px' }}
        />

        <div style={{ display: 'flex', gap: '1rem', marginTop: '0.5rem' }}>
          <button type="button" onClick={handleClose} style={{ flex: 1, padding: '0.9rem', background: 'transparent', border: '1px solid #555', color: '#fff', borderRadius: '4px', cursor: 'pointer' }}>
            Cancelar
          </button>
          <button type="submit" disabled={saving} style={{ flex: 1, padding: '0.9rem', background: '#c8a874', color: '#1a1408', fontWeight: 'bold', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
            {saving ? 'Guardando...' : isEditing ? 'Guardar Cambios' : 'Crear Producto'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default ProductForm;