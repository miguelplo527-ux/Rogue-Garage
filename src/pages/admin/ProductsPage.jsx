import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useProducts } from '../../hooks/useProducts';
import { productsService } from '../../services/productsService';
import * as ProductFormModule from '../../components/products/ProductForm';
import * as ProductListModule from '../../components/products/ProductList';
import { formatMoney } from '../../utils/formatters';

const ProductForm = ProductFormModule.default || ProductFormModule.ProductForm;
const ProductList = ProductListModule.default || ProductListModule.ProductList;

async function saveProductRecord(editingId, formData) {
  if (editingId) {
    const fn = productsService.update || productsService.updateProduct;
    if (typeof fn !== 'function') {
      throw new Error('No se encontró el método de actualización en productsService');
    }
    return fn.call(productsService, editingId, formData);
  }

  const fn = productsService.create || productsService.createProduct;
  if (typeof fn !== 'function') {
    throw new Error('No se encontró el método de creación en productsService');
  }
  return fn.call(productsService, formData);
}

async function deleteProductRecord(productId) {
  const fn = productsService.remove || productsService.deleteProduct || productsService.delete;
  if (typeof fn !== 'function') {
    throw new Error('No se encontró el método de eliminación en productsService');
  }
  return fn.call(productsService, productId);
}

export default function ProductsPage() {
  const { products = [], loading, reload } = useProducts();
  const [editingProduct, setEditingProduct] = useState(null);
  const [formKey, setFormKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState('all'); // all | low | out

  const stats = useMemo(() => {
    const total = products.length;
    const active = products.filter((p) => p.is_active !== false).length;
    const outOfStock = products.filter((p) => Number(p.stock ?? 0) <= 0).length;
    const lowStock = products.filter((p) => {
      const s = Number(p.stock ?? 0);
      return s > 0 && s <= 3;
    }).length;
    const catalogValue = products.reduce(
      (sum, p) => sum + Number(p.sale_price || 0) * Math.max(0, Number(p.stock || 0)),
      0
    );
    return { total, active, outOfStock, lowStock, catalogValue };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const s = Number(p.stock ?? 0);
      if (stockFilter === 'out' && s > 0) return false;
      if (stockFilter === 'low' && (s <= 0 || s > 3)) return false;
      if (!q) return true;

      const haystack = [
        p.name,
        p.brand,
        p.category,
        p.categories?.name,
        p.sku,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [products, search, stockFilter]);

  const handleSave = async (formData) => {
    if (saving) return;
    setSaving(true);
    try {
      await saveProductRecord(editingProduct?.id ?? null, formData);
      toast.success(editingProduct?.id ? 'Producto actualizado' : 'Producto creado en el catálogo');
      setEditingProduct(null);
      setFormKey((k) => k + 1);
      await reload?.();
    } catch (error) {
      console.error(error);
      toast.error(error?.message || 'No se pudo guardar el producto');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (product) => {
    if (!product?.id || deletingId) return;
    const confirmed = window.confirm(
      `¿Eliminar "${product.name || 'este producto'}" del catálogo? Esta acción no se puede deshacer.`
    );
    if (!confirmed) return;

    setDeletingId(product.id);
    try {
      await deleteProductRecord(product.id);
      if (editingProduct?.id === product.id) {
        setEditingProduct(null);
        setFormKey((k) => k + 1);
      }
      toast.success('Producto eliminado');
      await reload?.();
    } catch (error) {
      console.error(error);
      toast.error(error?.message || 'No se pudo eliminar el producto');
    } finally {
      setDeletingId(null);
    }
  };

  const handleCancelEdit = () => {
    setEditingProduct(null);
    setFormKey((k) => k + 1);
  };

  return (
    <div style={{ maxWidth: '1240px', margin: '0 auto' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '1.5rem',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div>
          <h1 style={{ color: '#fff', margin: 0, fontSize: '2rem' }}>Productos</h1>
          <p style={{ color: '#aab2c0', margin: '0.35rem 0 0 0' }}>
            Administra las piezas del catálogo, precios y disponibilidad. Para entrada por factura de proveedor, usa Compras.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => reload?.()}
            disabled={loading}
            style={{
              padding: '8px 14px',
              background: '#10141b',
              color: '#e2e8f0',
              border: '1px solid #4b576b',
              borderRadius: '6px',
              cursor: 'pointer',
            }}
          >
            {loading ? 'Actualizando...' : 'Actualizar lista'}
          </button>

          {editingProduct && (
            <button
              type="button"
              onClick={handleCancelEdit}
              style={{
                padding: '8px 14px',
                background: '#1d2430',
                color: '#c8a874',
                border: '1px solid #c8a874',
                borderRadius: '6px',
                cursor: 'pointer',
              }}
            >
              Cancelar edición
            </button>
          )}
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '1rem',
          marginBottom: '1.75rem',
        }}
      >
        <div style={{ background: '#1d2430', padding: '1rem 1.2rem', borderRadius: '8px', border: '1px solid #364152' }}>
          <div style={{ color: '#aab2c0', fontSize: '0.8rem' }}>Total productos</div>
          <div style={{ color: '#fff', fontSize: '1.45rem', fontWeight: 'bold', marginTop: '0.25rem' }}>
            {stats.total}{' '}
            <span style={{ fontSize: '0.8rem', color: '#8fa1b5', fontWeight: 'normal' }}>
              ({stats.active} activos)
            </span>
          </div>
        </div>

        <div style={{ background: '#1d2430', padding: '1rem 1.2rem', borderRadius: '8px', border: '1px solid #364152' }}>
          <div style={{ color: '#aab2c0', fontSize: '0.8rem' }}>Stock bajo (1–3)</div>
          <div style={{ color: '#e6b85c', fontSize: '1.45rem', fontWeight: 'bold', marginTop: '0.25rem' }}>
            {stats.lowStock}
          </div>
        </div>

        <div style={{ background: '#1d2430', padding: '1rem 1.2rem', borderRadius: '8px', border: '1px solid #364152' }}>
          <div style={{ color: '#aab2c0', fontSize: '0.8rem' }}>Sin stock</div>
          <div style={{ color: '#f06464', fontSize: '1.45rem', fontWeight: 'bold', marginTop: '0.25rem' }}>
            {stats.outOfStock}
          </div>
        </div>

        <div style={{ background: '#1d2430', padding: '1rem 1.2rem', borderRadius: '8px', border: '1px solid #364152' }}>
          <div style={{ color: '#aab2c0', fontSize: '0.8rem' }}>Valor en catálogo</div>
          <div style={{ color: '#c8a874', fontSize: '1.35rem', fontWeight: 'bold', marginTop: '0.25rem' }}>
            {formatMoney(stats.catalogValue)}
          </div>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: '2rem',
          alignItems: 'start',
        }}
      >
        <div style={{ background: '#1d2430', padding: '1.75rem', borderRadius: '10px', border: '1px solid #4b576b' }}>
          <h2 style={{ color: '#fff', marginTop: 0, marginBottom: '1rem', fontSize: '1.2rem' }}>
            {editingProduct ? `Editando: ${editingProduct.name || 'Producto'}` : 'Registrar nuevo producto'}
          </h2>
          {ProductForm ? (
            <ProductForm
              key={editingProduct?.id ? `edit-${editingProduct.id}` : `new-${formKey}`}
              initialData={editingProduct}
              onSubmit={handleSave}
              saving={saving}
            />
          ) : (
            <p style={{ color: '#f06464' }}>No se encontró el componente ProductForm.</p>
          )}
        </div>

        <div style={{ background: '#1d2430', padding: '1.75rem', borderRadius: '10px', border: '1px solid #4b576b' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.75rem',
              flexWrap: 'wrap',
              marginBottom: '1rem',
            }}
          >
            <h2 style={{ color: '#fff', margin: 0, fontSize: '1.2rem' }}>
              Catálogo ({filteredProducts.length} de {products.length})
            </h2>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar pieza, marca..."
                aria-label="Buscar producto"
                style={{
                  padding: '7px 11px',
                  background: '#10141b',
                  color: '#fff',
                  border: '1px solid #4b576b',
                  borderRadius: '6px',
                  fontSize: '0.85rem',
                }}
              />

              <select
                value={stockFilter}
                onChange={(e) => setStockFilter(e.target.value)}
                aria-label="Filtrar por stock"
                style={{
                  padding: '7px 10px',
                  background: '#10141b',
                  color: '#fff',
                  border: '1px solid #4b576b',
                  borderRadius: '6px',
                  fontSize: '0.85rem',
                }}
              >
                <option value="all">Todo el stock</option>
                <option value="low">Stock bajo (1–3)</option>
                <option value="out">Sin stock (0)</option>
              </select>
            </div>
          </div>

          {loading ? (
            <p style={{ color: '#aab2c0' }}>Cargando productos...</p>
          ) : filteredProducts.length === 0 ? (
            <p style={{ color: '#aab2c0', margin: '1rem 0 0 0' }}>
              No hay productos que coincidan con el filtro actual.
            </p>
          ) : ProductList ? (
            <ProductList
              products={filteredProducts}
              onEdit={(prod) => setEditingProduct(prod)}
              onDelete={handleDelete}
              deletingId={deletingId}
            />
          ) : (
            <p style={{ color: '#f06464' }}>No se encontró el componente ProductList.</p>
          )}
        </div>
      </div>
    </div>
  );
}