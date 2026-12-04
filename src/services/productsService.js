import { supabase } from './supabaseClient';

function sanitizeProductData(data = {}) {
  const cleanSku = typeof data.sku === 'string' ? data.sku.trim() : '';
  const payload = {
    ...data,
    sku: cleanSku ? cleanSku : null,
  };

  if (typeof payload.name === 'string') {
    payload.name = payload.name.trim();
  }
  if (typeof payload.description === 'string') {
    payload.description = payload.description.trim();
  }
  if (typeof payload.vehicle_model === 'string') {
    payload.vehicle_model = payload.vehicle_model.trim();
  }
  if ('sale_price' in payload && payload.sale_price !== undefined) {
    payload.sale_price = Number(payload.sale_price) || 0;
  }
  if ('cost_price' in payload && payload.cost_price !== undefined) {
    payload.cost_price = Number(payload.cost_price) || 0;
  }
  if ('min_stock' in payload && payload.min_stock !== undefined) {
    payload.min_stock = Number(payload.min_stock) || 0;
  }
  if ('stock' in payload && payload.stock !== undefined) {
    payload.stock = Number(payload.stock) || 0;
  }

  return payload;
}

async function getAllProducts() {
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .or('is_active.is.null,is_active.eq.true')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

// ✅ NUEVA FUNCIÓN AGREGADA AQUÍ
async function getProductById(id) {
  if (!id) throw new Error('Falta el ID del producto');
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .eq('id', id)
    .single();

  if (error) throw error;
  return data;
}

async function createProductItem(productData) {
  const payload = sanitizeProductData(productData);
  const { data, error } = await supabase
    .from('products')
    .insert([payload])
    .select()
    .single();

  if (error) throw error;
  return data;
}

async function updateProductItem(id, productData) {
  if (!id) throw new Error('Falta el ID del producto para actualizar');
  const payload = sanitizeProductData(productData);
  const { data, error } = await supabase
    .from('products')
    .update(payload)
    .eq('id', id)
    .select()
    .single();

  if (error) throw error;
  return data;
}

async function deletePurchasesByProductId(productId) {
  if (!productId) throw new Error('Falta el ID del producto para limpiar compras');
  const { error } = await supabase
    .from('purchases')
    .delete()
    .eq('product_id', productId);

  if (error) throw error;
  return true;
}

async function deleteProductItem(id) {
  if (!id) throw new Error('Falta el ID del producto para eliminar');

  const { error } = await supabase
    .from('products')
    .update({ is_active: false })
    .eq('id', id);

  if (error) throw error;
  return true;
}

export const productsService = {
  getAll: getAllProducts,
  getProducts: getAllProducts,
  getById: getProductById, // ✅ NUEVA CONEXIÓN AGREGADA AQUÍ
  create: createProductItem,
  createProduct: createProductItem,
  update: updateProductItem,
  updateProduct: updateProductItem,
  deletePurchasesByProductId,
  remove: deleteProductItem,
  delete: deleteProductItem,
  deleteProduct: deleteProductItem,
};

export default productsService;