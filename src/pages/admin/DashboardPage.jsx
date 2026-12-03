import { useEffect, useState } from 'react';
import { supabase } from '../../services/supabaseClient';
import { formatMoney } from '../../utils/formatters';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../config/routes';

export default function DashboardPage() {
  const [stats, setStats] = useState({
    ingresos: 0,
    compras: 0,
    utilidadBruta: 0,
    valorInventario: 0,
    ventasCount: 0,
    productosActivos: 0,
    stockBajo: [],
  });
  const [frequentModels, setFrequentModels] = useState([]);
  const [chartData, setChartData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [
          { data: products },
          { data: sales },
          { data: purchases },
          { data: modelsData, error: modelsError },
        ] = await Promise.all([
          supabase.from('products').select('id, name, sku, stock, min_stock, cost_price, sale_price').eq('is_active', true),
          supabase.from('sales').select('total, date, status').eq('status', 'completada'),
          supabase.from('purchases').select('total, date'),
          supabase.rpc('get_frequent_models', { lim: 5 }),
        ]);

        if (modelsError) {
          console.warn('get_frequent_models:', modelsError.message);
        } else {
          setFrequentModels(modelsData || []);
        }

        const prodList = products || [];
        const salesList = sales || [];
        const purchasesList = purchases || [];

        const ingresos = salesList.reduce((acc, s) => acc + Number(s.total || 0), 0);
        const compras = purchasesList.reduce((acc, c) => acc + Number(c.total || 0), 0);
        const valorInventario = prodList.reduce(
          (acc, p) => acc + Number(p.stock || 0) * Number(p.cost_price || 0),
          0
        );

        const bajos = prodList.filter((p) => Number(p.stock) <= Number(p.min_stock ?? 3));

        const last7Days = [...Array(7)].map((_, i) => {
          const d = new Date();
          d.setDate(d.getDate() - i);
          return {
            date: d.toISOString().split('T')[0],
            name: d.toLocaleDateString('es-CO', { weekday: 'short' }),
            ventas: 0,
            compras: 0,
          };
        }).reverse();

        salesList.forEach((sale) => {
          const saleDate = sale.date?.split('T')[0];
          const day = last7Days.find((d) => d.date === saleDate);
          if (day) day.ventas += Number(sale.total || 0);
        });

        purchasesList.forEach((purchase) => {
          const purDate = purchase.date?.split('T')[0];
          const day = last7Days.find((d) => d.date === purDate);
          if (day) day.compras += Number(purchase.total || 0);
        });

        setChartData(last7Days);
        setStats({
          ingresos,
          compras,
          utilidadBruta: ingresos - compras,
          valorInventario,
          ventasCount: salesList.length,
          productosActivos: prodList.length,
          stockBajo: bajos,
        });
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const cardStyle = {
    background: '#1d2430',
    padding: '1.5rem',
    borderRadius: '10px',
    border: '1px solid #4b576b',
    boxShadow: '0 4px 6px rgba(0,0,0,0.3)',
  };

  if (loading) return <div style={{ color: '#fff', padding: '2rem' }}>Cargando dashboard...</div>;

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ color: '#fff', fontSize: '2rem', margin: 0 }}>Resumen General</h1>
          <p style={{ color: '#aab2c0', margin: '0.4rem 0 0 0' }}>Monitoreo operativo y financiero de ROGUE GARAGE</p>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <Link to={ROUTES.ADMIN_PURCHASES || '/admin/purchases'} style={{ padding: '0.75rem 1.2rem', background: '#10141b', color: '#fff', border: '1px solid #4b576b', borderRadius: '6px', textDecoration: 'none', fontWeight: 'bold' }}>
            + Registrar Compra
          </Link>
          <Link to={ROUTES.ADMIN_PRODUCTS || '/admin/products'} style={{ padding: '0.75rem 1.2rem', background: '#c8a874', color: '#1a1408', borderRadius: '6px', textDecoration: 'none', fontWeight: 'bold' }}>
            Gestionar Catálogo
          </Link>
        </div>
      </div>

      {/* KPIs PRINCIPALES */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.25rem', marginBottom: '2rem' }}>
        <div style={cardStyle}>
          <span style={{ color: '#aab2c0', fontSize: '0.85rem' }}>Ingresos por Ventas</span>
          <p style={{ color: '#4caf50', fontSize: '1.75rem', margin: '0.5rem 0 0 0', fontWeight: 'bold' }}>{formatMoney(stats.ingresos)}</p>
          <small style={{ color: '#aab2c0' }}>{stats.ventasCount} ventas completadas</small>
        </div>

        <div style={cardStyle}>
          <span style={{ color: '#aab2c0', fontSize: '0.85rem' }}>Inversión en Compras</span>
          <p style={{ color: '#e5484d', fontSize: '1.75rem', margin: '0.5rem 0 0 0', fontWeight: 'bold' }}>{formatMoney(stats.compras)}</p>
          <small style={{ color: '#aab2c0' }}>Entradas de mercancía</small>
        </div>

        <div style={cardStyle}>
          <span style={{ color: '#aab2c0', fontSize: '0.85rem' }}>Flujo Neto (Ventas - Compras)</span>
          <p style={{ color: stats.utilidadBruta >= 0 ? '#c8a874' : '#e5484d', fontSize: '1.75rem', margin: '0.5rem 0 0 0', fontWeight: 'bold' }}>
            {formatMoney(stats.utilidadBruta)}
          </p>
          <small style={{ color: '#aab2c0' }}>Balance operativo</small>
        </div>

        <div style={cardStyle}>
          <span style={{ color: '#aab2c0', fontSize: '0.85rem' }}>Valor en Bodega</span>
          <p style={{ color: '#fff', fontSize: '1.75rem', margin: '0.5rem 0 0 0', fontWeight: 'bold' }}>{formatMoney(stats.valorInventario)}</p>
          <small style={{ color: '#aab2c0' }}>{stats.productosActivos} productos activos</small>
        </div>
      </div>

      {/* GRÁFICA + ALERTAS Y MODELOS FRECUENTES */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem' }}>
        <div style={{ ...cardStyle, gridColumn: 'span 2' }}>
          <h3 style={{ color: '#fff', marginTop: 0, marginBottom: '1.2rem', fontSize: '1.1rem' }}>
            Ventas vs. Compras (Últimos 7 días)
          </h3>
          <div style={{ width: '100%', height: 300 }}>
            <ResponsiveContainer>
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="colorVentas" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#c8a874" stopOpacity={0.7} />
                    <stop offset="95%" stopColor="#c8a874" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorCompras" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#e5484d" stopOpacity={0.5} />
                    <stop offset="95%" stopColor="#e5484d" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="name" stroke="#aab2c0" />
                <YAxis stroke="#aab2c0" tickFormatter={(v) => `$${v / 1000}k`} />
                <Tooltip
                  contentStyle={{ background: '#151a22', border: '1px solid #c8a874', borderRadius: '8px', color: '#fff' }}
                  formatter={(value, name) => [formatMoney(value), name === 'ventas' ? 'Ventas' : 'Compras']}
                />
                <Legend />
                <Area type="monotone" dataKey="ventas" stroke="#c8a874" strokeWidth={2.5} fill="url(#colorVentas)" />
                <Area type="monotone" dataKey="compras" stroke="#e5484d" strokeWidth={2} fill="url(#colorCompras)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div style={cardStyle}>
            <h3 style={{ color: '#fff', marginTop: 0, marginBottom: '1.2rem', fontSize: '1.1rem' }}>
              Modelos Más Vendidos (180 días)
            </h3>
            {frequentModels.length === 0 ? (
              <p style={{ color: '#8892a2', fontSize: '0.88rem', margin: 0 }}>
                Sin modelos registrados aún en ventas completadas.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {frequentModels.map((m) => (
                  <div
                    key={m.model}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#10141b', padding: '0.65rem 0.9rem', borderRadius: '6px', border: '1px solid #333d4d' }}
                  >
                    <span style={{ color: '#fff', fontSize: '0.9rem', fontWeight: '500' }}>{m.model}</span>
                    <span style={{ color: '#c8a874', fontWeight: 'bold', fontSize: '0.85rem' }}>{m.units} unds</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={cardStyle}>
            <h3 style={{ color: '#fff', marginTop: 0, marginBottom: '1.2rem', fontSize: '1.1rem' }}>
              Alertas de Stock Bajo ({stats.stockBajo.length})
            </h3>
            {stats.stockBajo.length === 0 ? (
              <p style={{ color: '#4caf50', fontSize: '0.9rem', textAlign: 'center', marginTop: '1rem' }}>
                Todo el inventario está por encima del mínimo.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '220px', overflowY: 'auto' }}>
                {stats.stockBajo.map((p) => (
                  <div
                    key={p.id}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#10141b', padding: '0.75rem 1rem', borderRadius: '6px', border: '1px solid rgba(229, 72, 77, 0.35)' }}
                  >
                    <div>
                      <div style={{ color: '#fff', fontWeight: 'bold', fontSize: '0.9rem' }}>{p.name}</div>
                      <div style={{ color: '#aab2c0', fontSize: '0.75rem' }}>SKU: {p.sku || 'N/A'}</div>
                    </div>
                    <span style={{ color: '#e5484d', fontWeight: 'bold', fontSize: '0.85rem' }}>
                      {p.stock} unds
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}