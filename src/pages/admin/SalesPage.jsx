import { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { useProducts } from '../../hooks/useProducts';
import { supabase } from '../../services/supabaseClient';
import { formatMoney, formatDate } from '../../utils/formatters';
import { exportToCSV, exportTableToPDF } from '../../utils/reportExporter';
import NotificationBell from '../../components/common/NotificationBell';

export default function SalesPage() {
  const { products, reload } = useProducts();

  const [activeTab, setActiveTab] = useState('pos'); // 'pos' | 'historial'
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState([]);
  const [customerName, setCustomerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Efectivo');
  const [saving, setSaving] = useState(false);

  // Historial de ventas
  const [salesHistory, setSalesHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter(
        (p) =>
          p.is_active !== false &&
          (String(p.name || '').toLowerCase().includes(q) ||
            String(p.sku || '').toLowerCase().includes(q))
      )
      .slice(0, 8);
  }, [products, search]);

  const addToCart = (product) => {
    const availableStock = Number(product.stock ?? 0);
    if (availableStock <= 0) {
      return toast.error('Este producto no tiene stock disponible');
    }

    setCart((prev) => {
      const existing = prev.find((item) => String(item.id) === String(product.id));
      if (existing) {
        if (existing.quantity >= availableStock) {
          toast.error(`Solo hay ${availableStock} unidades disponibles`);
          return prev;
        }
        return prev.map((item) =>
          String(item.id) === String(product.id)
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [
        ...prev,
        {
          id: product.id,
          sku: product.sku,
          name: product.name,
          price: Number(product.sale_price ?? 0),
          stock: availableStock,
          quantity: 1,
        },
      ];
    });

    setSearch('');
  };

  // Sumar o restar con botones + / -
  const stepQuantity = (productId, delta) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (String(item.id) !== String(productId)) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          if (nextQty > item.stock) {
            toast.error(`Máximo disponible: ${item.stock} unds`);
            return { ...item, quantity: item.stock };
          }
          return { ...item, quantity: nextQty };
        })
        .filter(Boolean)
    );
  };

  // Escribir el número exacto en el input
  const setExactQuantity = (productId, rawValue) => {
    const parsed = parseInt(rawValue, 10);
    setCart((prev) =>
      prev.map((item) => {
        if (String(item.id) !== String(productId)) return item;
        if (Number.isNaN(parsed) || parsed < 1) {
          return { ...item, quantity: 1 };
        }
        if (parsed > item.stock) {
          toast.error(`Solo hay ${item.stock} unidades en stock`);
          return { ...item, quantity: item.stock };
        }
        return { ...item, quantity: parsed };
      })
    );
  };

  const removeFromCart = (productId) => {
    setCart((prev) => prev.filter((item) => String(item.id) !== String(productId)));
  };

  const totalSale = useMemo(
    () => cart.reduce((acc, item) => acc + Number(item.price || 0) * Number(item.quantity || 0), 0),
    [cart]
  );

  const loadSalesHistory = async () => {
    setLoadingHistory(true);
    try {
      const { data, error } = await supabase
        .from('sales')
        .select('*')
        .order('date', { ascending: false })
        .limit(100);

      if (error) throw error;
      setSalesHistory(data || []);
    } catch (err) {
      console.error(err);
      toast.error('No se pudo cargar el historial de ventas');
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'historial') {
      loadSalesHistory();
    }
  }, [activeTab]);

  const handleConfirmSale = async () => {
    if (cart.length === 0) {
      return toast.error('Agrega al menos un producto a la venta');
    }

    setSaving(true);
    try {
      const itemsSummary = cart
        .map((i) => `${i.name} (x${i.quantity})`)
        .join(', ');

      const salePayload = {
        customer_name: customerName.trim() || 'Cliente General',
        payment_method: paymentMethod,
        total: totalSale,
        status: 'completada',
        date: new Date().toISOString(),
        items_summary: itemsSummary,
      };

      const { error: saleError } = await supabase.from('sales').insert(salePayload);
      if (saleError) throw saleError;

      // Descontar stock de cada producto
      for (const item of cart) {
        const { error: rpcError } = await supabase.rpc('decrement_stock', {
          product_id: item.id,
          amount: item.quantity,
        });

        if (rpcError) {
          const newStock = Math.max(0, Number(item.stock) - Number(item.quantity));
          const { error: updateError } = await supabase
            .from('products')
            .update({ stock: newStock })
            .eq('id', item.id);
          if (updateError) throw updateError;
        }
      }

      toast.success(`Venta confirmada por ${formatMoney(totalSale)}`);
      setCart([]);
      setCustomerName('');
      reload();
      if (activeTab === 'historial') {
        loadSalesHistory();
      }
    } catch (err) {
      console.error(err);
      toast.error('Error al confirmar la venta: ' + (err.message || 'Revisa la consola'));
    } finally {
      setSaving(false);
    }
  };

  const totalHistorialVentas = salesHistory.reduce((acc, s) => acc + Number(s.total || 0), 0);

  const handleExportSalesCSV = () => {
    exportToCSV(
      `historial-ventas-${new Date().toISOString().slice(0, 10)}`,
      ['Fecha', 'Cliente', 'Detalle', 'Método de Pago', 'Estado', 'Total'],
      salesHistory.map((s) => [
        formatDate(s.date),
        s.customer_name || 'Cliente General',
        s.items_summary || '-',
        s.payment_method || 'Efectivo',
        s.status || 'completada',
        Number(s.total || 0),
      ])
    );
  };

  const handleExportSalesPDF = () => {
    exportTableToPDF({
      title: 'Historial de Ventas',
      subtitle: 'ROGUE GARAGE — CONTROL DE INGRESOS',
      filename: `historial-ventas-${new Date().toISOString().slice(0, 10)}`,
      columns: ['Fecha', 'Cliente', 'Detalle', 'Pago', 'Estado', 'Total'],
      rows: salesHistory.map((s) => [
        formatDate(s.date),
        s.customer_name || 'Cliente General',
        s.items_summary || '-',
        s.payment_method || 'Efectivo',
        s.status || 'completada',
        formatMoney(s.total || 0),
      ]),
      summaryText: `Total Ventas: ${formatMoney(totalHistorialVentas)} | Registros: ${salesHistory.length}`,
    });
  };

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
      {/* HEADER CON NOTIFICACIONES Y PESTAÑAS */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '2rem',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <h1 style={{ color: '#fff', margin: 0, fontSize: '2rem' }}>Módulo de Ventas</h1>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <NotificationBell role="admin" />

          <div
            style={{
              display: 'flex',
              background: '#1d2430',
              borderRadius: '8px',
              padding: '4px',
              border: '1px solid #4b576b',
            }}
          >
            <button
              type="button"
              onClick={() => setActiveTab('pos')}
              style={{
                padding: '8px 16px',
                background: activeTab === 'pos' ? '#c8a874' : 'transparent',
                color: activeTab === 'pos' ? '#1a1408' : '#aab2c0',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontWeight: 'bold',
              }}
            >
              Punto de Venta
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('historial')}
              style={{
                padding: '8px 16px',
                background: activeTab === 'historial' ? '#c8a874' : 'transparent',
                color: activeTab === 'historial' ? '#1a1408' : '#aab2c0',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontWeight: 'bold',
              }}
            >
              Historial
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'pos' ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
            gap: '2rem',
            alignItems: 'start',
          }}
        >
          {/* BUSCADOR Y TABLA DE PRODUCTOS EN LA VENTA */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div style={{ position: 'relative' }}>
              <input
                type="text"
                placeholder="Buscar producto por nombre o SKU..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.95rem 1rem',
                  background: '#1d2430',
                  border: '1px solid #4b576b',
                  color: '#fff',
                  borderRadius: '8px',
                  boxSizing: 'border-box',
                }}
              />

              {filteredProducts.length > 0 && (
                <div
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 6px)',
                    left: 0,
                    right: 0,
                    background: '#1d2430',
                    border: '1px solid #c8a874',
                    borderRadius: '8px',
                    zIndex: 50,
                    maxHeight: '260px',
                    overflowY: 'auto',
                    boxShadow: '0 8px 20px rgba(0,0,0,0.5)',
                  }}
                >
                  {filteredProducts.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => addToCart(p)}
                      style={{
                        width: '100%',
                        padding: '0.8rem 1rem',
                        background: 'transparent',
                        border: 'none',
                        borderBottom: '1px solid #2b3442',
                        color: '#fff',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 'bold' }}>{p.name}</div>
                        <div style={{ fontSize: '0.78rem', color: '#aab2c0' }}>
                          SKU: {p.sku || 'N/A'} · Stock: {p.stock ?? 0}
                        </div>
                      </div>
                      <span style={{ color: '#c8a874', fontWeight: 'bold' }}>
                        {formatMoney(p.sale_price)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div
              style={{
                background: '#1d2430',
                borderRadius: '10px',
                border: '1px solid #4b576b',
                overflowX: 'auto',
              }}
            >
              <table style={{ width: '100%', borderCollapse: 'collapse', color: '#fff' }}>
                <thead>
                  <tr
                    style={{
                      background: '#10141b',
                      color: '#aab2c0',
                      textAlign: 'left',
                      fontSize: '0.88rem',
                    }}
                  >
                    <th style={{ padding: '0.9rem 1rem' }}>Producto</th>
                    <th style={{ padding: '0.9rem 1rem' }}>Cant.</th>
                    <th style={{ padding: '0.9rem 1rem' }}>Subtotal</th>
                    <th style={{ padding: '0.9rem 1rem', textAlign: 'center' }}>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {cart.length === 0 ? (
                    <tr>
                      <td colSpan="4" style={{ padding: '2rem', textAlign: 'center', color: '#8892a2' }}>
                        Busca y selecciona un producto para agregarlo a la venta.
                      </td>
                    </tr>
                  ) : (
                    cart.map((item) => (
                      <tr key={item.id} style={{ borderBottom: '1px solid #2b3442' }}>
                        <td style={{ padding: '0.9rem 1rem' }}>
                          <div style={{ fontWeight: 'bold' }}>{item.name}</div>
                          <div style={{ fontSize: '0.75rem', color: '#aab2c0' }}>
                            Unit.: {formatMoney(item.price)} · Disp.: {item.stock}
                          </div>
                        </td>

                        {/* CONTROLES DE CANTIDAD: - , NÚMERO EXACTO Y + */}
                        <td style={{ padding: '0.9rem 1rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={() => stepQuantity(item.id, -1)}
                              style={{
                                width: '28px',
                                height: '28px',
                                background: '#10141b',
                                color: '#fff',
                                border: '1px solid #4b576b',
                                borderRadius: '4px',
                                cursor: 'pointer',
                                fontWeight: 'bold',
                              }}
                            >
                              -
                            </button>

                            <input
                              type="number"
                              min="1"
                              max={item.stock}
                              value={item.quantity}
                              onChange={(e) => setExactQuantity(item.id, e.target.value)}
                              aria-label={`Cantidad de ${item.name}`}
                              style={{
                                width: '58px',
                                padding: '5px 6px',
                                background: '#10141b',
                                color: '#fff',
                                border: '1px solid #c8a874',
                                borderRadius: '4px',
                                textAlign: 'center',
                                fontWeight: 'bold',
                              }}
                            />

                            <button
                              type="button"
                              onClick={() => stepQuantity(item.id, 1)}
                              style={{
                                width: '28px',
                                height: '28px',
                                background: '#10141b',
                                color: '#c8a874',
                                border: '1px solid #c8a874',
                                borderRadius: '4px',
                                cursor: 'pointer',
                                fontWeight: 'bold',
                              }}
                            >
                              +
                            </button>
                          </div>
                        </td>

                        <td style={{ padding: '0.9rem 1rem', color: '#c8a874', fontWeight: 'bold' }}>
                          {formatMoney(item.price * item.quantity)}
                        </td>

                        <td style={{ padding: '0.9rem 1rem', textAlign: 'center' }}>
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.id)}
                            style={{
                              background: 'rgba(229, 72, 77, 0.15)',
                              border: '1px solid #e5484d',
                              color: '#e5484d',
                              borderRadius: '4px',
                              padding: '4px 10px',
                              cursor: 'pointer',
                              fontWeight: 'bold',
                            }}
                          >
                            ✕
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* RESUMEN DE VENTA */}
          <div
            style={{
              background: '#1d2430',
              padding: '2rem',
              borderRadius: '10px',
              border: '1px solid #4b576b',
              display: 'flex',
              flexDirection: 'column',
              gap: '1.25rem',
            }}
          >
            <h2
              style={{
                color: '#fff',
                margin: 0,
                fontSize: '1.2rem',
                borderBottom: '1px solid #4b576b',
                paddingBottom: '0.9rem',
              }}
            >
              Resumen de Venta
            </h2>

            <input
              type="text"
              placeholder="Nombre del cliente (Opcional)"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              style={{
                padding: '0.9rem 1rem',
                background: '#10141b',
                border: '1px solid #4b576b',
                color: '#fff',
                borderRadius: '6px',
              }}
            />

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingTop: '0.25rem',
              }}
            >
              <span style={{ color: '#aab2c0', fontSize: '1rem' }}>Total a Pagar:</span>
              <span style={{ color: '#c8a874', fontSize: '1.6rem', fontWeight: 'bold' }}>
                {formatMoney(totalSale)}
              </span>
            </div>

            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              style={{
                padding: '0.9rem 1rem',
                background: '#10141b',
                border: '1px solid #4b576b',
                color: '#fff',
                borderRadius: '6px',
              }}
            >
              <option value="Efectivo">Efectivo</option>
              <option value="Transferencia">Transferencia</option>
              <option value="Tarjeta">Tarjeta</option>
              <option value="Nequi / Daviplata">Nequi / Daviplata</option>
            </select>

            <button
              type="button"
              disabled={saving}
              onClick={handleConfirmSale}
              style={{
                padding: '1rem',
                background: '#c8a874',
                color: '#1a1408',
                fontWeight: 'bold',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '1rem',
              }}
            >
              {saving ? 'Confirmando...' : 'Confirmar Venta'}
            </button>
          </div>
        </div>
      ) : (
        /* HISTORIAL DE VENTAS CON EXPORTACIÓN CSV Y PDF */
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '1rem',
              gap: '10px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ color: '#aab2c0', fontSize: '0.95rem' }}>
              Total acumulado en ventas:{' '}
              <strong style={{ color: '#4caf50' }}>{formatMoney(totalHistorialVentas)}</strong>
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={handleExportSalesCSV}
                style={{
                  padding: '8px 14px',
                  background: '#1d2430',
                  color: '#fff',
                  border: '1px solid #4b576b',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontWeight: 'bold',
                }}
              >
                Exportar Tabla (CSV)
              </button>
              <button
                type="button"
                onClick={handleExportSalesPDF}
                style={{
                  padding: '8px 14px',
                  background: '#c8a874',
                  color: '#1a1408',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontWeight: 'bold',
                }}
              >
                Descargar PDF
              </button>
            </div>
          </div>

          <div
            style={{
              background: '#1d2430',
              borderRadius: '8px',
              border: '1px solid #4b576b',
              overflowX: 'auto',
            }}
          >
            <table style={{ width: '100%', color: '#fff', borderCollapse: 'collapse' }}>
              <thead>
                <tr
                  style={{
                    background: '#10141b',
                    color: '#aab2c0',
                    textAlign: 'left',
                    fontSize: '0.9rem',
                  }}
                >
                  <th style={{ padding: '1rem' }}>Fecha</th>
                  <th style={{ padding: '1rem' }}>Cliente</th>
                  <th style={{ padding: '1rem' }}>Detalle</th>
                  <th style={{ padding: '1rem' }}>Pago</th>
                  <th style={{ padding: '1rem' }}>Estado</th>
                  <th style={{ padding: '1rem' }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {loadingHistory ? (
                  <tr>
                    <td colSpan="6" style={{ padding: '2.5rem', textAlign: 'center', color: '#aab2c0' }}>
                      Cargando historial...
                    </td>
                  </tr>
                ) : salesHistory.length === 0 ? (
                  <tr>
                    <td colSpan="6" style={{ padding: '2.5rem', textAlign: 'center', color: '#8892a2' }}>
                      No hay ventas registradas aún.
                    </td>
                  </tr>
                ) : (
                  salesHistory.map((sale) => (
                    <tr key={sale.id} style={{ borderBottom: '1px solid #333d4d' }}>
                      <td style={{ padding: '1rem', color: '#aab2c0', fontSize: '0.85rem' }}>
                        {formatDate(sale.date)}
                      </td>
                      <td style={{ padding: '1rem' }}>{sale.customer_name || 'Cliente General'}</td>
                      <td style={{ padding: '1rem', color: '#aab2c0', fontSize: '0.88rem' }}>
                        {sale.items_summary || '-'}
                      </td>
                      <td style={{ padding: '1rem' }}>{sale.payment_method || 'Efectivo'}</td>
                      <td style={{ padding: '1rem' }}>
                        <span
                          style={{
                            background: 'rgba(76, 175, 80, 0.15)',
                            color: '#4caf50',
                            padding: '4px 8px',
                            borderRadius: '4px',
                            fontSize: '0.8rem',
                            fontWeight: 'bold',
                          }}
                        >
                          {sale.status || 'completada'}
                        </span>
                      </td>
                      <td style={{ padding: '1rem', color: '#4caf50', fontWeight: 'bold' }}>
                        {formatMoney(sale.total || 0)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}