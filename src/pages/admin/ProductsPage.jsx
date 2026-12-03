import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useProducts } from '../../hooks/useProducts';
import { productsService } from '../../services/productsService';
import * as ProductFormModule from '../../components/products/ProductForm';
import * as ProductListModule from '../../components/products/ProductList';
import { formatMoney } from '../../utils/formatters';

const ProductForm = ProductFormModule.default || ProductFormModule.ProductForm;
const ProductList = ProductListModule.default || ProductListModule.ProductList;

function normalizeProductPayload(formData) {
  const cleanSku = typeof formData?.sku === 'string' ? formData.sku.trim() : '';
  return {
    ...formData,
    sku: cleanSku ? cleanSku : null,
    name: typeof formData?.name === 'string' ? formData.name.trim() : '',
    description: typeof formData?.description === 'string' ? formData.description.trim() : '',
    vehicle_model:
      typeof formData?.vehicle_model === 'string' ? formData.vehicle_model.trim() : '',
    sale_price: Number(formData?.sale_price ?? 0) || 0,
    cost_price: Number(formData?.cost_price ?? 0) || 0,
    min_stock: Number(formData?.min_stock ?? 3) || 0,
    stock: Number(formData?.stock ?? 0) || 0,
  };
}

export default function ProductsPage() {
  const { products = [], loading, reload } = useProducts();
  const [editingProduct, setEditingProduct] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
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
      return s > 0 && s <= Number(p.min_stock ?? 3);
    }).length;
    const catalogValue = products.reduce(
      (sum, p) => sum + (Number(p.sale_price) || 0) * Math.max(0, Number(p.stock) || 0),
      0
    );
    return { total, active, outOfStock, lowStock, catalogValue };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products.filter((p) => {
      const s = Number(p.stock ?? 0);
      const minS = Number(p.min_stock ?? 3);
      if (stockFilter === 'out' && s > 0) return false;
      if (stockFilter === 'low' && (s <= 0 || s > minS)) return false;
      if (!query) return true;

      const text = [
        p.name,
        p.sku,
        p.brand,
        p.category,
        p.categories?.name,
        p.vehicle_model,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return text.includes(query);
    });
  }, [products, search, stockFilter]);

  const openNewForm = () => {
    setEditingProduct(null);
    setFormKey((k) => k + 1);
    setFormOpen(true);
  };

  const openEditForm = (product) => {
    setEditingProduct(product);
    setFormKey((k) => k + 1);
    setFormOpen(true);
  };

  const closeForm = () => {
    setEditingProduct(null);
    setFormOpen(false);
    setFormKey((k) => k + 1);
  };

  const refreshList = async () => {
    if (typeof reload === 'function') {
      await reload();
    }
  };

  const handleSave = async (formData) => {
    if (saving) return;
    setSaving(true);
    try {
      const payload = normalizeProductPayload(formData);

      if (editingProduct?.id) {
        const updateFn = productsService?.update || productsService?.updateProduct;
        if (typeof updateFn !== 'function') {
          throw new Error('No se encontró el método de actualización en productsService');
        }
        await updateFn.call(productsService, editingProduct.id, payload);
        toast.success('Producto actualizado');
      } else {
        const createFn = productsService?.create || productsService?.createProduct;
        if (typeof createFn !== 'function') {
          throw new Error('No se encontró el método de creación en productsService');
        }
        await createFn.call(productsService, payload);
        toast.success('Producto creado con stock inicial 0. Registra entradas en Compras.');
      }

      closeForm();
      await refreshList();
    } catch (error) {
      console.error(error);
      const message =
        error?.code === '23505'
          ? 'Ese SKU ya existe en otro producto. Usa un SKU único o déjalo vacío.'
          : error?.message || 'No se pudo guardar el producto';
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (product) => {
    if (!product?.id || deletingId) return;
    const confirmed = window.confirm(
      `¿Eliminar "${product.name || 'este producto'}" del catálogo?`
    );
    if (!confirmed) return;

    setDeletingId(product.id);
    try {
      const deleteFn =
        productsService?.remove || productsService?.deleteProduct || productsService?.delete;
      if (typeof deleteFn !== 'function') {
        throw new Error('No se encontró el método de eliminación en productsService');
      }
      await deleteFn.call(productsService, product.id);
      if (editingProduct?.id === product.id) {
        closeForm();
      }
      toast.success('Producto eliminado');
      await refreshList();
    } catch (error) {
      console.error(error);
      toast.error(error?.message || 'No se pudo eliminar el producto');
    } finally {
      setDeletingId(null);
    }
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
            Gestiona el catálogo, precios y disponibilidad. Las entradas de inventario se registran en Compras.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={openNewForm}
            style={{
              padding: '8px 14px',
              background: '#c8a874',
              color: '#10141b',
              border: 'none',
              borderRadius: '6px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            + Nuevo producto
          </button>

          <button
            type="button"
            onClick={refreshList}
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
          <div style={{ color: '#aab2c0', fontSize: '0.8rem' }}>Stock bajo</div>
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
              placeholder="Buscar por nombre, SKU, marca..."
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
              <option value="low">Stock bajo</option>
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
            onEdit={openEditForm}
            onDelete={handleDelete}
            deletingId={deletingId}
          />
        ) : (
          <p style={{ color: '#f06464' }}>No se encontró el componente ProductList.</p>
        )}
      </div>

      {formOpen && ProductForm && (
        <ProductForm
          key={editingProduct?.id ? `edit-${editingProduct.id}` : `new-${formKey}`}
          productToEdit={editingProduct}
          initialData={editingProduct}
          onSubmit={handleSave}
          onSuccess={refreshList}
          onCancel={closeForm}
          onClose={closeForm}
          saving={saving}
        />
      )}
    </div>
  );
}