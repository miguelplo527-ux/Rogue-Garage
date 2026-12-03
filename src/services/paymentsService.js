import { supabase } from './supabaseClient';
import { DEFAULT_PAYMENT_METHOD } from '../config/paymentMethods';

const HAS_ORDER_ITEMS_STOCK_TRIGGER = false;

function generateReference() {
  const randomPart = Math.random().toString(36).substring(2, 7).toUpperCase();
  return `RG-${Date.now()}-${randomPart}`;
}

export const paymentsService = {
  async startCheckout(items, paymentMethod = DEFAULT_PAYMENT_METHOD) {
    if (!Array.isArray(items) || items.length === 0) {
      const err = new Error('El carrito está vacío');
      err.code = 'empty_cart';
      throw err;
    }

    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData?.user) {
      const err = new Error('Debes iniciar sesión para hacer el pedido');
      err.code = 'unauthenticated';
      throw err;
    }

    const user = authData.user;

    const { data: profile } = await supabase
      .from('profiles')
      .select('full_name, phone, shipping_address, shipping_city')
      .eq('id', user.id)
      .maybeSingle();

    if (!profile?.phone || !profile?.shipping_address || !profile?.shipping_city) {
      const err = new Error('Faltan datos de envío');
      err.code = 'missing_shipping';
      throw err;
    }

    // Consultar precios y stock reales en products para impedir alteración de montos
    const productIds = items.map((i) => i.id);
    const { data: dbProducts, error: prodError } = await supabase
      .from('products')
      .select('id, name, stock, sale_price, is_active')
      .in('id', productIds);

    if (prodError) throw prodError;

    const verifiedItems = [];

    for (const item of items) {
      const dbProd = (dbProducts || []).find((p) => String(p.id) === String(item.id));
      if (!dbProd || dbProd.is_active === false) {
        const err = new Error('Producto no disponible');
        err.code = 'unavailable';
        err.details = { product: item.name || 'producto' };
        throw err;
      }

      const qty = Math.max(1, Math.min(10, Math.floor(Number(item.quantity || 1))));
      const available = Number(dbProd.stock ?? 0);

      if (available < qty) {
        const err = new Error('Stock insuficiente');
        err.code = 'stock';
        err.details = { product: dbProd.name };
        throw err;
      }

      const realPrice = Number(dbProd.sale_price || 0);
      verifiedItems.push({
        product_id: dbProd.id,
        name: dbProd.name,
        quantity: qty,
        unit_price: realPrice,
        subtotal: realPrice * qty,
      });
    }

    const exactTotal = verifiedItems.reduce((sum, i) => sum + i.subtotal, 0);
    const reference = generateReference();

    const { data: createdOrder, error: orderError } = await supabase
      .from('orders')
      .insert({
        user_id: user.id,
        reference,
        status: 'pendiente',
        payment_method: paymentMethod,
        total: exactTotal,
        customer_name: profile.full_name || user.email,
        customer_phone: profile.phone,
        shipping_address: profile.shipping_address,
        shipping_city: profile.shipping_city,
      })
      .select('*')
      .single();

    if (orderError) throw orderError;

    const orderItemsRows = verifiedItems.map((item) => ({
      order_id: createdOrder.id,
      product_id: item.product_id,
      name: item.name,
      quantity: item.quantity,
      unit_price: item.unit_price,
    }));

    const { error: itemsError } = await supabase
      .from('order_items')
      .insert(orderItemsRows);

    if (itemsError) throw itemsError;

    return {
      order: createdOrder,
      redirectTo: `/pedido?ref=${encodeURIComponent(reference)}`,
    };
  },

  async getOrderByReference(reference) {
    if (!reference) return null;

    const { data, error } = await supabase
      .from('orders')
      .select('*, order_items(*)')
      .eq('reference', reference)
      .maybeSingle();

    if (error) throw error;
    return data;
  },

  async markOrderAsPaid(reference) {
    const order = await this.getOrderByReference(reference);
    if (!order) return null;
    if (order.status === 'pagado') return order;

    const { data: updatedOrder, error: updateError } = await supabase
      .from('orders')
      .update({ status: 'pagado' })
      .eq('id', order.id)
      .neq('status', 'pagado')
      .select('*')
      .single();

    if (updateError) throw updateError;

    for (const item of order.order_items || []) {
      if (!item.product_id) continue;

      if (!HAS_ORDER_ITEMS_STOCK_TRIGGER) {
        const { error: rpcError } = await supabase.rpc('decrement_stock', {
          product_id: item.product_id,
          amount: Number(item.quantity),
        });
        if (rpcError) throw rpcError;
      }

      const { error: movError } = await supabase
        .from('inventory_movements')
        .insert({
          product_id: item.product_id,
          type: 'salida',
          quantity: Number(item.quantity),
          reason: `Pedido ${order.reference}`,
        });
      if (movError) throw movError;
    }

    return updatedOrder;
  },
};