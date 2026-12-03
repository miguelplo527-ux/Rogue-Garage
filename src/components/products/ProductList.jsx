import { formatMoney } from '../../utils/formatters';

const FALLBACK_IMG =
  'https://res.cloudinary.com/mapdf6uz/image/upload/f_auto,q_auto/v1796327369/cld-sample-5.jpg';

export function ProductList({ products = [], onEdit, onDelete, deletingId = null }) {
  if (!Array.isArray(products) || products.length === 0) {
    return (
      <p style={{ color: '#aab2c0', margin: 0 }}>
        No hay productos registrados todavía.
      </p>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      {products.map((product) => {
        const stock = Number(product.stock ?? 0);
        const minStock = Number(product.min_stock ?? 3);
        const isOut = stock <= 0;
        const isLow = stock > 0 && stock <= minStock;

        return (
          <div
            key={product.id}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '1rem',
              flexWrap: 'wrap',
              padding: '0.9rem 1rem',
              borderRadius: '8px',
              background: '#10141b',
              border: '1px solid #2e3746',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', minWidth: '220px', flex: 1 }}>
              <img
                src={product.image_url || FALLBACK_IMG}
                alt={product.name || 'Producto'}
                loading="lazy"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = FALLBACK_IMG;
                }}
                style={{
                  width: '56px',
                  height: '56px',
                  objectFit: 'cover',
                  borderRadius: '6px',
                  border: '1px solid #364152',
                  flexShrink: 0,
                  background: '#1d2430',
                }}
              />

              <div>
                <div style={{ color: '#fff', fontWeight: 600, fontSize: '0.95rem' }}>
                  {product.name}
                </div>
                <div style={{ color: '#aab2c0', fontSize: '0.8rem', marginTop: '0.15rem' }}>
                  {[
                    product.sku,
                    product.brand,
                    product.category || product.categories?.name,
                    product.vehicle_model,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
                <div style={{ fontSize: '0.82rem', marginTop: '0.25rem' }}>
                  <strong style={{ color: '#c8a874' }}>
                    {typeof formatMoney === 'function'
                      ? formatMoney(product.sale_price)
                      : `$${Number(product.sale_price || 0).toLocaleString('es-CO')}`}
                  </strong>
                  <span
                    style={{
                      marginLeft: '0.65rem',
                      color: isOut ? '#f06464' : isLow ? '#e6b85c' : '#8fa1b5',
                    }}
                  >
                    Stock: {stock}
                  </span>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={() => typeof onEdit === 'function' && onEdit(product)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '6px',
                  border: '1px solid #4b576b',
                  background: '#1d2430',
                  color: '#fff',
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                }}
              >
                Editar
              </button>

              <button
                type="button"
                onClick={() => typeof onDelete === 'function' && onDelete(product)}
                disabled={deletingId === product.id}
                style={{
                  padding: '6px 12px',
                  borderRadius: '6px',
                  border: '1px solid rgba(240, 100, 100, 0.45)',
                  background: 'rgba(240, 100, 100, 0.12)',
                  color: '#f06464',
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                }}
              >
                {deletingId === product.id ? 'Borrando...' : 'Eliminar'}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default ProductList;