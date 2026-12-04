import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { supabase } from '../../services/supabaseClient';
import { formatMoney } from '../../utils/formatters';
import { chime, store, timeAgo, waNumber } from '../../utils/notifyUtils';

/* =====================================================================
   Notificaciones del admin: avisa cuando entra un pedido PAGADO en la tienda.
   - Instantáneo con Supabase Realtime, y respaldo cada 60 s por si falla.
   - Discreto: campana pequeña, aviso corto de 7 s, sonido apagado por defecto.
   ===================================================================== */

const SEEN_KEY = 'rg_admin_notif_seen';
const SOUND_KEY = 'rg_admin_notif_sound';
const POLL_MS = 60 * 1000;

const eventTime = (o) => new Date(o.paid_at || o.updated_at || o.created_at).getTime() || 0;

const readSeen = () => {
  const saved = Number(store.get(SEEN_KEY));
  if (saved) return saved;
  const now = Date.now();           // primera vez: no se marca como nuevo lo anterior
  store.set(SEEN_KEY, now);
  return now;
};

const itemsText = (o) => (o.order_items || []).map((i) => `${i.quantity} × ${i.name}`).join(', ');

const CSS = `
@keyframes rgnIn { from { opacity: 0; transform: translateY(8px) scale(.98); } to { opacity: 1; transform: none; } }
@keyframes rgnToast { from { opacity: 0; transform: translateX(14px); } to { opacity: 1; transform: none; } }
@keyframes rgnPulse { 0% { box-shadow: 0 0 0 0 rgba(200,168,116,.55); } 100% { box-shadow: 0 0 0 9px rgba(200,168,116,0); } }
.rgn-fab { position: fixed; right: 37px; bottom: 112px; width: 48px; height: 48px; border-radius: 50%; background: #1d2430;
  border: 1px solid #4b576b; color: #c8a874; cursor: pointer; z-index: 9998; display: flex; align-items: center; justify-content: center;
  font-size: 1.05rem; transition: border-color .2s, transform .2s; box-shadow: 0 6px 18px rgba(0,0,0,.35); }
.rgn-fab:hover { border-color: #c8a874; transform: translateY(-1px); }
.rgn-dot { position: absolute; top: 9px; right: 10px; width: 9px; height: 9px; border-radius: 50%; background: #c8a874;
  border: 2px solid #1d2430; animation: rgnPulse 1.6s ease-out 3; }
.rgn-panel { position: fixed; right: 30px; bottom: 172px; width: 370px; max-width: calc(100vw - 24px); max-height: min(68vh, 540px);
  display: flex; flex-direction: column; background: #1d2430; border: 1px solid #4b576b; border-radius: 14px; z-index: 9999;
  box-shadow: 0 18px 50px rgba(0,0,0,.55); overflow: hidden; animation: rgnIn .18s ease-out; }
.rgn-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 14px 16px; border-bottom: 1px solid #2a3342; }
.rgn-head strong { color: #fff; font-size: 1rem; font-family: var(--font-display, inherit); letter-spacing: .3px; }
.rgn-icon-btn { background: none; border: none; color: #7b8697; cursor: pointer; font-size: .9rem; padding: 6px; border-radius: 6px; }
.rgn-icon-btn:hover { color: #c8a874; background: rgba(200,168,116,.08); }
.rgn-list { overflow-y: auto; }
.rgn-item { padding: 13px 16px; border-bottom: 1px solid #2a3342; cursor: pointer; transition: background .15s; }
.rgn-item:hover { background: rgba(255,255,255,.025); }
.rgn-row { display: flex; gap: 12px; align-items: flex-start; }
.rgn-ico { width: 34px; height: 34px; border-radius: 10px; background: rgba(76,175,80,.14); color: #5bbf7a; display: flex;
  align-items: center; justify-content: center; flex-shrink: 0; font-size: .9rem; }
.rgn-title { color: #fff; font-size: .9rem; font-weight: 600; display: flex; align-items: center; gap: 8px; }
.rgn-new { width: 7px; height: 7px; border-radius: 50%; background: #c8a874; flex-shrink: 0; }
.rgn-sub { color: #aab2c0; font-size: .8rem; margin-top: 2px; line-height: 1.35; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.rgn-meta { color: #7b8697; font-size: .72rem; margin-top: 4px; }
.rgn-detail { margin: 12px 0 0 46px; padding: 12px; background: #151a22; border: 1px solid #2a3342; border-radius: 10px; font-size: .82rem; color: #aab2c0; display: flex; flex-direction: column; gap: 6px; }
.rgn-detail b { color: #fff; font-weight: 600; }
.rgn-line { display: flex; justify-content: space-between; gap: 10px; }
.rgn-wa { display: inline-flex; align-items: center; gap: 8px; margin-top: 6px; padding: 8px 12px; border-radius: 8px; background: rgba(76,175,80,.14);
  color: #7bd47f; text-decoration: none; font-weight: 700; font-size: .8rem; align-self: flex-start; border: 1px solid rgba(76,175,80,.35); }
.rgn-wa:hover { background: rgba(76,175,80,.22); }
.rgn-empty { padding: 36px 20px; text-align: center; color: #7b8697; font-size: .88rem; }
.rgn-empty i { display: block; font-size: 1.6rem; color: #4b576b; margin-bottom: 10px; }
.rgn-toast { display: flex; gap: 12px; align-items: center; max-width: 340px; background: #1d2430; border: 1px solid #4b576b; border-left: 3px solid #c8a874;
  border-radius: 10px; padding: 11px 14px; box-shadow: 0 10px 30px rgba(0,0,0,.45); cursor: pointer; animation: rgnToast .25s ease-out; }
.rgn-toast .t1 { color: #fff; font-weight: 700; font-size: .88rem; }
.rgn-toast .t2 { color: #aab2c0; font-size: .78rem; margin-top: 1px; }
@media (max-width: 520px) { .rgn-fab { right: 22px; bottom: 100px; } .rgn-panel { right: 12px; bottom: 160px; } }
`;

function OrderToast({ order, onOpen, id }) {
  return (
    <div className="rgn-toast" role="status" onClick={() => { onOpen(order.id); toast.dismiss(id); }}>
      <span className="rgn-ico"><i className="fa-solid fa-bag-shopping" /></span>
      <div>
        <div className="t1">Nuevo pedido · {formatMoney(order.total)}</div>
        <div className="t2">{itemsText(order) || 'Pago confirmado'}</div>
      </div>
    </div>
  );
}

export default function AdminNotifications() {
  const [orders, setOrders] = useState([]);
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [seen, setSeen] = useState(readSeen);
  const [highlightFrom, setHighlightFrom] = useState(Infinity);
  const [sound, setSound] = useState(() => store.get(SOUND_KEY) === '1');

  const known = useRef(null);          // null = todavía no se hizo la primera carga
  const soundRef = useRef(sound);
  const seenRef = useRef(seen);
  const rootRef = useRef(null);
  soundRef.current = sound;
  seenRef.current = seen;

  const openPanel = useCallback((orderId) => {
    setHighlightFrom(seenRef.current);   // lo que llegó después de la última vez se marca como nuevo
    const now = Date.now();
    store.set(SEEN_KEY, now);
    setSeen(now);
    setExpanded(orderId || null);
    setOpen(true);
  }, []);

  const closePanel = useCallback(() => {
    setOpen(false);
    setExpanded(null);
    setHighlightFrom(Infinity);
  }, []);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('orders')
      .select('*, order_items(*)')
      .eq('status', 'pagado')
      .order('created_at', { ascending: false })
      .limit(15);
    if (error) {
      console.error('Notificaciones de pedidos:', error.message);
      return;
    }
    const list = data || [];
    setOrders(list);

    if (known.current === null) {                 // primera carga: solo se memoriza
      known.current = new Set(list.map((o) => o.id));
      return;
    }
    const fresh = list.filter((o) => !known.current.has(o.id));
    fresh.forEach((o) => known.current.add(o.id));
    fresh.reverse().forEach((o) => {
      toast.custom((t) => <OrderToast order={o} id={t.id} onOpen={openPanel} />, { duration: 7000, position: 'top-right' });
    });
    if (fresh.length && soundRef.current) chime();
  }, [openPanel]);

  useEffect(() => {
    load();
    const poll = setInterval(load, POLL_MS);
    let pingTimer;
    const ping = () => {
      clearTimeout(pingTimer);
      pingTimer = setTimeout(load, 600);
    };
    const channel = supabase
      .channel('admin-orders-bell')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, ping)
      .subscribe();
    window.addEventListener('focus', load);
    return () => {
      clearInterval(poll);
      clearTimeout(pingTimer);
      window.removeEventListener('focus', load);
      supabase.removeChannel(channel);
    };
  }, [load]);

  // Cerrar con clic afuera o con Escape
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (rootRef.current && !rootRef.current.contains(e.target)) closePanel(); };
    const onKey = (e) => { if (e.key === 'Escape') closePanel(); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, closePanel]);

  const toggleSound = () => {
    const next = !sound;
    setSound(next);
    store.set(SOUND_KEY, next ? '1' : '0');
    if (next) chime();
  };

  const unread = orders.filter((o) => eventTime(o) > seen).length;

  return (
    <div ref={rootRef}>
      <style>{CSS}</style>

      <button
        type="button"
        className="rgn-fab"
        aria-label={unread ? `Notificaciones: ${unread} pedidos nuevos` : 'Notificaciones'}
        aria-expanded={open}
        onClick={() => (open ? closePanel() : openPanel())}
        title="Pedidos"
      >
        <i className="fa-regular fa-bell" />
        {unread > 0 && <span className="rgn-dot" />}
      </button>

      {open && (
        <div className="rgn-panel" role="dialog" aria-label="Pedidos recientes">
          <div className="rgn-head">
            <strong>Pedidos recientes</strong>
            <button type="button" className="rgn-icon-btn" onClick={toggleSound} title={sound ? 'Sonido activado' : 'Sonido apagado'} aria-label="Alternar sonido">
              <i className={`fa-solid ${sound ? 'fa-volume-high' : 'fa-volume-xmark'}`} />
            </button>
          </div>

          <div className="rgn-list">
            {orders.length === 0 ? (
              <div className="rgn-empty">
                <i className="fa-regular fa-bell-slash" />
                Aún no hay pedidos pagados.<br />Te avisaremos apenas llegue uno.
              </div>
            ) : orders.map((o) => {
              const isOpen = expanded === o.id;
              const isNew = eventTime(o) > highlightFrom;
              const wa = waNumber(o.customer_phone);
              return (
                <div key={o.id} className="rgn-item" onClick={() => setExpanded(isOpen ? null : o.id)}>
                  <div className="rgn-row">
                    <span className="rgn-ico"><i className="fa-solid fa-bag-shopping" /></span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="rgn-title">
                        Pedido pagado · {formatMoney(o.total)}
                        {isNew && <span className="rgn-new" aria-label="nuevo" />}
                      </div>
                      <div className="rgn-sub">{itemsText(o) || 'Sin detalle de productos'}</div>
                      <div className="rgn-meta">{[o.shipping_city, timeAgo(o.paid_at || o.updated_at || o.created_at)].filter(Boolean).join(' · ')}</div>
                    </div>
                    <i className={`fa-solid fa-chevron-${isOpen ? 'up' : 'down'}`} style={{ color: '#4b576b', fontSize: '.7rem', marginTop: 6 }} />
                  </div>

                  {isOpen && (
                    <div className="rgn-detail" onClick={(e) => e.stopPropagation()}>
                      {(o.order_items || []).map((i) => (
                        <div className="rgn-line" key={i.id}>
                          <span>{i.quantity} × {i.name}</span>
                          <b>{formatMoney(i.quantity * i.unit_price)}</b>
                        </div>
                      ))}
                      <div className="rgn-line" style={{ borderTop: '1px solid #2a3342', paddingTop: 6 }}>
                        <span>Total</span><b>{formatMoney(o.total)}</b>
                      </div>
                      {o.customer_name && <div>Cliente: <b>{o.customer_name}</b></div>}
                      {o.customer_phone && <div>Teléfono: <b>{o.customer_phone}</b></div>}
                      {(o.shipping_address || o.shipping_city) && (
                        <div>Envío: <b>{[o.shipping_address, o.shipping_city].filter(Boolean).join(', ')}</b></div>
                      )}
                      {o.reference && <div style={{ color: '#7b8697', fontSize: '.74rem' }}>Ref. {o.reference}</div>}
                      {wa && (
                        <a
                          className="rgn-wa"
                          href={`https://wa.me/${wa}?text=${encodeURIComponent('Hola, te escribimos de Rogue Garage por tu pedido. ¡Gracias por tu compra!')}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <i className="fa-brands fa-whatsapp" /> Escribir al cliente
                        </a>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}