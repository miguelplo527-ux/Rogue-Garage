import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { useProducts } from '../../hooks/useProducts';
import { supabase } from '../../services/supabaseClient';
import { formatMoney, formatDate } from '../../utils/formatters';
import { exportToCSV, exportTableToPDF } from '../../utils/reportExporter';

export default function PurchasesPage() {
  const { products, reload } = useProducts();

  // Pestaña activa: 'registro' o 'historial'
  const [activeTab, setActiveTab] = useState('registro');
  const [loading, setLoading] = useState(false);

  // Proveedores
  const [suppliers, setSuppliers] = useState([]);
  const [selectedSupplier, setSelectedSupplier] = useState('');
  const [showNewSupplier, setShowNewSupplier] = useState(false);
  const [newSupplierName, setNewSupplierName] = useState('');

  // Ítem actual a agregar a la compra y lista de ítems
  const [selectedProduct, setSelectedProduct] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unitCost, setUnitCost] = useState('');
  const [items, setItems] = useState([]);

  // Historial de compras
  const [history, setHistory] = useState([]);

  useEffect(() => {
    supabase
      .from('suppliers')
      .select('*')
      .order('name')
      .then(({ data }) => setSuppliers(data || []));
  }, []);

  const loadHistory = async () => {
    const { data, error } = await supabase
      .from('purchases')
      .select('*, products(name, sku), suppliers(name), profiles(full_name)')
      .order('date', { ascending: false })
      .limit(100);

    if (error) {
      console.error(error);
      toast.error('No se pudo cargar el historial de compras');
      return;
    }
    setHistory(data || []);
  };

  useEffect(() => {
    if (activeTab === 'historial') {
      loadHistory();
    }
  }, [activeTab]);

  // Al elegir un producto, precarga su costo actual de proveedor si existe
  const handleSelectProduct = (productId) => {
    setSelectedProduct(productId);
    const found = products.find((p) => String(p.id) === String(productId));
    if (found && found.cost_price != null) {
      setUnitCost(String(found.cost_price));
    }
  };

  const saveSupplier = async () => {
    if (!newSupplierName.trim()) return;
    const { data, error } = await supabase
      .from('suppliers')
      .insert({ name: newSupplierName.trim() })
      .select()
      .single();

    if (!error && data) {
      setSuppliers((prev) => [...prev, data]);
      setSelectedSupplier(data.id);
      setShowNewSupplier(false);
      setNewSupplierName('');
      toast.success('Proveedor agregado');
    } else {
      toast.error('Error al crear proveedor');
    }
  };

  const handleAddItem = () => {
    const qtyNum = Number(quantity);
    const costNum = Number(unitCost);

    if (!selectedProduct) return toast.error('Selecciona un producto');
    if (!qtyNum || qtyNum <= 0) return toast.error('Ingresa una cantidad válida');
    if (unitCost === '' || Number.isNaN(costNum) || costNum < 0) {
      return toast.error('Ingresa un costo por unidad (proveedor) válido');
    }

    const prod = products.find((p) => String(p.id) === String(selectedProduct));
    if (!prod) return;

    setItems((prev) => [
      ...prev,
      {
        tempId: `${prod.id}-${Date.now()}-${Math.random()}`,
        product_id: prod.id,
        name: prod.name,
        sku: prod.sku,
        current_stock: Number(prod.stock || 0),
        quantity: qtyNum,
        unit_cost: costNum,
        subtotal: qtyNum * costNum,
      },
    ]);

    setSelectedProduct('');
    setQuantity('');
    setUnitCost('');
  };

  const handleRemoveItem = (tempId) => {
    setItems((prev) => prev.filter((item) => item.tempId !== tempId));
  };

  const totalOrder = items.reduce((acc, item) => acc + item.subtotal, 0);

  const handlePurchase = async (e) => {
    e.preventDefault();

    let finalItems = [...items];
    if (finalItems.length === 0 && selectedProduct && quantity && unitCost !== '') {
      const prod = products.find((p) => String(p.id) === String(selectedProduct));
      if (prod && Number(quantity) > 0) {
        finalItems = [
          {
            product_id: prod.id,
            quantity: Number(quantity),
            unit_cost: Number(unitCost),
            subtotal: Number(quantity) * Number(unitCost),
          },
        ];
      }
    }

    if (finalItems.length === 0) {
      return toast.error('Agrega al menos un producto a la compra');
    }

    setLoading(true);
    try {
      const rowsToInsert = finalItems.map((item) => ({
        product_id: item.product_id,
        quantity: item.quantity,
        unit_cost: item.unit_cost,
        total: item.subtotal,
        supplier_id: selectedSupplier || null,
      }));

      // 1. Insertar registro de compra
      const { error: purchaseError } = await supabase.from('purchases').insert(rowsToInsert);
      if (purchaseError) throw purchaseError;

      // 2. Incrementar stock, registrar entrada en inventory_movements y actualizar cost_price
      for (const item of finalItems) {
        const { error: rpcError } = await supabase.rpc('increment_stock', {
          product_id: item.product_id,
          amount: item.quantity,
        });
        if (rpcError) throw rpcError;

        const { error: movementError } = await supabase
          .from('inventory_movements')
          .insert({
            product_id: item.product_id,
            type: 'entrada',
            quantity: item.quantity,
            reason: 'Compra',
          });
        if (movementError) throw movementError;

        const { error: costError } = await supabase
          .from('products')
          .update({
            cost_price: item.unit_cost,
            updated_at: new Date().toISOString(),
          })
          .eq('id', item.product_id);
        if (costError) throw costError;
      }

      toast.success('Compra registrada, stock e historial de inventario actualizados');
      setItems([]);
      setSelectedProduct('');
      setQuantity('');
      setUnitCost('');
      reload();
      if (activeTab === 'historial') {
        loadHistory();
      }
    } catch (error) {
      console.error(error);
      toast.error('Error al registrar compra: ' + (error.message || 'Revisa consola'));
    } finally {
      setLoading(false);
    }
  };

  const totalHistorial = history.reduce((acc, item) => acc + Number(item.total || 0), 0);

  const handleExportPDF = () => {
    exportTableToPDF({
      title: 'Historial de Compras y Entrada de Mercancía',
      subtitle: 'ROGUE GARAGE — CONTROL OPERATIVO',
      filename: `historial-compras-${new Date().toISOString().slice(0, 10)}`,
      columns: ['Fecha y Hora', 'Producto', 'Proveedor', 'Cant.', 'Costo Proveedor Unit.', 'Total', 'Registrado por'],
      rows: history.map((p) => [
        formatDate(p.date),
        p.products?.name || 'Producto eliminado',
        p.suppliers?.name || 'Sin proveedor',
        p.quantity,
        formatMoney(p.unit_cost),
        formatMoney(p.total),
        p.profiles?.full_name || 'Admin',
      ]),
      summaryText: `Total Compras: ${formatMoney(totalHistorial)} | Registros: ${history.length}`,
    });
  };

  const handleExportCSV = () => {
    exportToCSV(
      `historial-compras-${new Date().toISOString().slice(0, 10)}`,
      ['Fecha y Hora', 'Producto', 'Proveedor', 'Cantidad', 'Costo Proveedor Unitario', 'Total', 'Registrado por'],
      history.map((p) => [
        formatDate(p.date),
        p.products?.name || 'Producto eliminado',
        p.suppliers?.name || 'Sin proveedor',
        p.quantity,
        p.unit_cost,
        p.total,
        p.profiles?.full_name || 'Admin',
      ])
    );
  };

  const selectedProductData = products.find((p) => String(p.id) === String(selectedProduct));
  const draftSubtotal =
    items.length === 0 && selectedProduct && quantity && unitCost !== ''
      ? Number(quantity || 0) * Number(unitCost || 0)
      : totalOrder;

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
      {/* HEADER CON PESTAÑAS */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem' }}>
        <h1 style={{ color: '#fff', margin: 0, fontSize: '2rem' }}>Entrada de Mercancía</h1>

        <div style={{ display: 'flex', background: '#1d2430', borderRadius: '8px', padding: '4px', border: '1px solid #4b576b' }}>
          <button
            type="button"
            onClick={() => setActiveTab('registro')}
            style={{
              padding: '8px 16px',
              background: activeTab === 'registro' ? '#c8a874' : 'transparent',
              color: activeTab === 'registro' ? '#1a1408' : '#aab2c0',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer',
              fontWeight: 'bold',
            }}
          >
            Registrar Compra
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

      {activeTab === 'registro' ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '2rem' }}>
          {/* FORMULARIO DE COMPRA */}
          <div style={{ background: '#1d2430', padding: '2rem', borderRadius: '10px', border: '1px solid #4b576b' }}>
            <h2 style={{ color: '#fff', marginTop: 0, fontSize: '1.2rem', borderBottom: '1px solid #4b576b', paddingBottom: '1rem' }}>
              Registrar Nueva Compra
            </h2>

            <form onSubmit={handlePurchase} style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem', marginTop: '1.5rem' }}>
              <div>
                <label style={{ color: '#aab2c0', fontSize: '0.9rem', display: 'block', marginBottom: '0.5rem' }}>Proveedor</label>
                <div style={{ display: 'flex', gap: '10px' }}>
                  <select
                    value={selectedSupplier}
                    onChange={(e) => setSelectedSupplier(e.target.value)}
                    style={{ flex: 1, padding: '0.9rem', background: '#10141b', border: '1px solid #4b576b', color: '#fff', borderRadius: '6px' }}
                  >
                    <option value="">-- Seleccionar Proveedor --</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setShowNewSupplier(!showNewSupplier)}
                    style={{ padding: '0 1rem', background: '#4b576b', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}
                  >
                    {showNewSupplier ? 'Cancelar' : '+ Nuevo'}
                  </button>
                </div>

                {showNewSupplier && (
                  <div style={{ marginTop: '10px', display: 'flex', gap: '10px', background: '#151a22', padding: '10px', borderRadius: '6px', border: '1px solid #c8a874' }}>
                    <input
                      type="text"
                      placeholder="Nombre del nuevo proveedor"
                      value={newSupplierName}
                      onChange={(e) => setNewSupplierName(e.target.value)}
                      style={{ flex: 1, padding: '0.7rem', background: '#10141b', border: '1px solid #4b576b', color: '#fff', borderRadius: '4px' }}
                    />
                    <button
                      type="button"
                      onClick={saveSupplier}
                      style={{ padding: '0 1.2rem', background: '#c8a874', color: '#1a1408', border: 'none', borderRadius: '4px', fontWeight: 'bold', cursor: 'pointer' }}
                    >
                      Guardar
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label style={{ color: '#aab2c0', fontSize: '0.9rem', display: 'block', marginBottom: '0.5rem' }}>Producto del catálogo</label>
                <select
                  value={selectedProduct}
                  onChange={(e) => handleSelectProduct(e.target.value)}
                  style={{ width: '100%', padding: '0.9rem', background: '#10141b', border: '1px solid #4b576b', color: '#fff', borderRadius: '6px' }}
                >
                  <option value="">-- Elegir producto --</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (Stock actual: {p.stock})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div>
                  <label style={{ color: '#aab2c0', fontSize: '0.9rem', display: 'block', marginBottom: '0.5rem' }}>Cantidad que llega</label>
                  <input
                    type="number"
                    min="1"
                    placeholder="Ej: 10"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    style={{ width: '100%', padding: '0.9rem', background: '#10141b', border: '1px solid #4b576b', color: '#fff', borderRadius: '6px', boxSizing: 'border-box' }}
                  />
                </div>
                <div>
                  <label style={{ color: '#aab2c0', fontSize: '0.9rem', display: 'block', marginBottom: '0.5rem' }}>
                    Costo por unidad (lo que pagas al proveedor)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="Ej: 45000 (costo proveedor)"
                    value={unitCost}
                    onChange={(e) => setUnitCost(e.target.value)}
                    style={{ width: '100%', padding: '0.9rem', background: '#10141b', border: '1px solid #4b576b', color: '#fff', borderRadius: '6px', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleAddItem}
                style={{ padding: '0.8rem', background: '#10141b', color: '#c8a874', fontWeight: 'bold', border: '1px solid #c8a874', borderRadius: '6px', cursor: 'pointer' }}
              >
                + Agregar producto a la orden
              </button>

              <button
                type="submit"
                disabled={loading}
                style={{ padding: '1rem', background: '#c8a874', color: '#1a1408', fontWeight: 'bold', border: 'none', borderRadius: '6px', cursor: 'pointer', marginTop: '0.5rem' }}
              >
                {loading ? 'Registrando...' : `Confirmar Compra (${formatMoney(draftSubtotal)})`}
              </button>
            </form>
          </div>

          {/* DETALLE DE LA ORDEN / RESUMEN */}
          <div style={{ background: '#1d2430', padding: '2rem', borderRadius: '10px', border: '1px solid #4b576b', height: 'fit-content' }}>
            <h2 style={{ color: '#fff', marginTop: 0, fontSize: '1.2rem', borderBottom: '1px solid #4b576b', paddingBottom: '1rem' }}>
              Detalle de la Compra
            </h2>

            {items.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '1rem' }}>
                {items.map((item) => (
                  <div
                    key={item.tempId}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#10141b', padding: '0.75rem 1rem', borderRadius: '6px', border: '1px solid #333d4d' }}
                  >
                    <div>
                      <div style={{ color: '#fff', fontWeight: 'bold', fontSize: '0.9rem' }}>{item.name}</div>
                      <div style={{ color: '#aab2c0', fontSize: '0.8rem' }}>
                        {item.quantity} unds × {formatMoney(item.unit_cost)} (costo proveedor)
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span style={{ color: '#c8a874', fontWeight: 'bold' }}>{formatMoney(item.subtotal)}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(item.tempId)}
                        style={{ background: 'transparent', border: 'none', color: '#e5484d', cursor: 'pointer', fontWeight: 'bold' }}
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}

                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#fff', borderTop: '1px solid #4b576b', paddingTop: '1rem', marginTop: '0.5rem', fontWeight: 'bold', fontSize: '1.1rem' }}>
                  <span>Total Compra (a pagar a proveedor):</span>
                  <span style={{ color: '#c8a874' }}>{formatMoney(totalOrder)}</span>
                </div>
              </div>
            ) : selectedProductData ? (
              <div style={{ marginTop: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                <h3 style={{ color: '#fff', margin: 0 }}>{selectedProductData.name}</h3>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#aab2c0' }}>
                  <span>Costo proveedor (actual):</span>
                  <span>{formatMoney(selectedProductData.cost_price)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#aab2c0' }}>
                  <span>Precio al público (venta):</span>
                  <span style={{ color: '#c8a874' }}>{formatMoney(selectedProductData.sale_price)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#fff', borderTop: '1px solid #333', paddingTop: '1rem', fontWeight: 'bold' }}>
                  <span>Stock resultante:</span>
                  <span>
                    {selectedProductData.stock} + {Number(quantity || 0)} = {Number(selectedProductData.stock || 0) + Number(quantity || 0)}
                  </span>
                </div>
              </div>
            ) : (
              <p style={{ color: '#8892a2', marginTop: '2rem', textAlign: 'center' }}>
                Agrega productos a la orden o selecciona uno para ver su resumen.
              </p>
            )}
          </div>
        </div>
      ) : (
        /* PESTAÑA HISTORIAL CON EXPORTACIÓN A TABLA (CSV) Y PDF */
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{ color: '#aab2c0', fontSize: '0.95rem' }}>
              Total acumulado en historial: <strong style={{ color: '#c8a874' }}>{formatMoney(totalHistorial)}</strong>
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={handleExportCSV}
                style={{ padding: '8px 14px', background: '#1d2430', color: '#fff', border: '1px solid #4b576b', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}
              >
                Exportar Tabla (CSV)
              </button>
              <button
                type="button"
                onClick={handleExportPDF}
                style={{ padding: '8px 14px', background: '#c8a874', color: '#1a1408', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}
              >
                Descargar PDF
              </button>
            </div>
          </div>

          <div style={{ background: '#1d2430', borderRadius: '8px', border: '1px solid #4b576b', overflowX: 'auto' }}>
            <table style={{ width: '100%', color: '#fff', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: '#10141b', color: '#aab2c0', textAlign: 'left', fontSize: '0.9rem' }}>
                  <th style={{ padding: '1rem' }}>Fecha y Hora</th>
                  <th style={{ padding: '1rem' }}>Producto</th>
                  <th style={{ padding: '1rem' }}>Proveedor</th>
                  <th style={{ padding: '1rem' }}>Cant.</th>
                  <th style={{ padding: '1rem' }}>Costo Proveedor Unit.</th>
                  <th style={{ padding: '1rem' }}>Total</th>
                  <th style={{ padding: '1rem' }}>Registrado por</th>
                </tr>
              </thead>
              <tbody>
                {history.map((purchase) => (
                  <tr key={purchase.id} style={{ borderBottom: '1px solid #333d4d' }}>
                    <td style={{ padding: '1rem', color: '#aab2c0', fontSize: '0.85rem' }}>{formatDate(purchase.date)}</td>
                    <td style={{ padding: '1rem' }}>{purchase.products?.name || 'Producto eliminado'}</td>
                    <td style={{ padding: '1rem', color: '#aab2c0' }}>{purchase.suppliers?.name || 'Sin proveedor'}</td>
                    <td style={{ padding: '1rem' }}>{purchase.quantity}</td>
                    <td style={{ padding: '1rem' }}>{formatMoney(purchase.unit_cost)}</td>
                    <td style={{ padding: '1rem', color: '#e5484d', fontWeight: 'bold' }}>{formatMoney(purchase.total)}</td>
                    <td style={{ padding: '1rem' }}>{purchase.profiles?.full_name || 'Admin'}</td>
                  </tr>
                ))}
                {history.length === 0 && (
                  <tr>
                    <td colSpan="7" style={{ padding: '3rem', textAlign: 'center', color: '#8892a2' }}>
                      No hay compras registradas aún.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}