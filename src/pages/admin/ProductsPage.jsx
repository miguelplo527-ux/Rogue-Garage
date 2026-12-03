import { useState } from 'react';
import toast from 'react-hot-toast';
import { useProducts } from '../../hooks/useProducts';
import { productsService } from '../../services/productsService';
import * as ProductFormModule from '../../components/products/ProductForm';
import * as ProductListModule from '../../components/products/ProductList';

const ProductForm = ProductFormModule.default || ProductFormModule.ProductForm;
const ProductList = ProductListModule.default || ProductListModule.ProductList;

function normalizeProductPayload(formData) {
  const cleanSku = typeof formData?.sku === 'string' ? formData.sku.trim() : '';
  return {
    ...formData,
    sku: cleanSku ? cleanSku : null,
    sale_price: Number(formData?.sale_price ?? 0),
    min_stock: Number(formData?.min_stock ?? 3),
    stock: Number(formData?.stock ?? 0),
  };
}

export default function ProductsPage() {
  const { products = [], loading, reload } = useProducts();
  const [editingProduct, setEditingProduct] = useState(null);
  const [formResetKey, setFormResetKey] = useState(0);
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setEditingProduct(null);
    setFormResetKey((k) => k + 1);
  };

  const handleSave = async (formData) => {
    if (saving) return;
    setSaving(true);
    try {
      const payload = normalizeProductPayload(formData);

      if (editingProduct?.id) {
        const updateFn = productsService?.update || productsService?.updateProduct;
        if (typeof updateFn !== 'function') {
          throw new Error('Método de actualización no disponible en productsService');
        }
        await updateFn.call(productsService, editingProduct.id, payload);
        toast.success('Producto actualizado');
      } else {
        const createFn = productsService?.create || productsService?.createProduct;
        if (typeof createFn !== 'function') {
          throw new Error('Método de creación no disponible en productsService');
        }
        await createFn.call(productsService, payload);
        toast.success('Producto creado');
      }

      resetForm();
      if (typeof reload === 'function') {
        await reload();
      }
    } catch (error) {
      console.error(error);
      const msg =
        error?.code === '23505'
          ? 'Ese SKU ya está registrado en otro producto. Usa uno diferente o déjalo vacío.'
          : error?.message || 'No se pudo guardar el producto';
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (product) => {
    if (!product?.id) return;
    const ok = window.confirm(`¿Eliminar "${product.name || 'este producto'}"?`);
    if (!ok) return;

    try {
      const deleteFn =
        productsService?.remove || productsService?.deleteProduct || productsService?.delete;
      if (typeof deleteFn !== 'function') {
        throw new Error('Método de eliminación no disponible en productsService');
      }
      await deleteFn.call(productsService, product.id);
      if (editingProduct?.id === product.id) {
        resetForm();
      }
      toast.success('Producto eliminado');
      if (typeof reload === 'function') {
        await reload();
      }
    } catch (error) {
      console.error(error);
      toast.error(error?.message || 'No se pudo eliminar el producto');
    }
  };

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '1.75rem',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div>
          <h1 style={{ color: '#fff', margin: 0, fontSize: '2rem' }}>Productos</h1>
          <p style={{ color: '#aab2c0', margin: '0.35rem 0 0 0' }}>
            Administra los productos del catálogo de Rogue Garage.
          </p>
        </div>

        {editingProduct && (
          <button
            type="button"
            onClick={resetForm}
            style={{
              padding: '8px 14px',
              background: '#1d2430',
              color: '#fff',
              border: '1px solid #4b576b',
              borderRadius: '6px',
              cursor: 'pointer',
            }}
          >
            Cancelar edición
          </button>
        )}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: '2rem',
          alignItems: 'start',
        }}
      >
        <div
          style={{
            background: '#1d2430',
            padding: '1.75rem',
            borderRadius: '10px',
            border: '1px solid #4b576b',
          }}
        >
          <h2 style={{ color: '#fff', marginTop: 0, fontSize: '1.2rem' }}>
            {editingProduct ? 'Editar producto' : 'Registrar producto'}
          </h2>
          {ProductForm ? (
            <ProductForm
              key={editingProduct?.id ? `edit-${editingProduct.id}` : `new-${formResetKey}`}
              initialData={editingProduct}
              onSubmit={handleSave}
              onCancel={resetForm}
              onClose={resetForm}
              saving={saving}
            />
          ) : (
            <p style={{ color: '#f06464' }}>No se encontró ProductForm.</p>
          )}
        </div>

        <div
          style={{
            background: '#1d2430',
            padding: '1.75rem',
            borderRadius: '10px',
            border: '1px solid #4b576b',
          }}
        >
          <h2 style={{ color: '#fff', marginTop: 0, fontSize: '1.2rem' }}>
            Productos ({products.length})
          </h2>
          {loading ? (
            <p style={{ color: '#aab2c0' }}>Cargando productos...</p>
          ) : ProductList ? (
            <ProductList
              products={products}
              onEdit={(prod) => setEditingProduct(prod)}
              onDelete={handleDelete}
            />
          ) : (
            <p style={{ color: '#f06464' }}>No se encontró ProductList.</p>
          )}
        </div>
      </div>
    </div>
  );
}