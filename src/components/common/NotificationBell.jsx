import { useState, useEffect, useRef } from 'react';
import { supabase } from '../../services/supabaseClient';
import { formatMoney } from '../../utils/formatters';

export default function NotificationBell({ role = 'admin', variant = 'floating' }) {
  const [notifications, setNotifications] = useState([]);
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef(null);

  const storageKey = `rg_notifications_${role}`;

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
      if (Array.isArray(saved)) setNotifications(saved);
    } catch {
      setNotifications([]);
    }
  }, [storageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(notifications.slice(0, 30)));
    } catch {
      // Ignorar errores de almacenamiento
    }
  }, [notifications, storageKey]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const pushNotification = (item) => {
    setNotifications((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        read: false,
        createdAt: new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }),
        ...item,
      },
      ...prev,
    ]);
  };

  useEffect(() => {
    const channel = supabase.channel(`rg-live-notifs-${role}-${variant}`);

    if (role === 'admin') {
      channel.on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'sales' },
        (payload) => {
          const row = payload.new || {};
          const monto = row.total != null ? ` por ${formatMoney(Number(row.total))}` : '';
          const cliente = row.customer_name ? ` (${row.customer_name})` : '';
          pushNotification({
            title: 'Nueva compra / venta registrada',
            message: `Se registró una compra${cliente}${monto}.`,
            type: 'sale',
          });
        }
      );
    }

    if (role === 'client') {
      channel.on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'products' },
        (payload) => {
          const row = payload.new || {};
          if (row.is_active === false) return;
          const precio = row.sale_price != null ? ` — ${formatMoney(Number(row.sale_price))}` : '';
          pushNotification({
            title: 'Nuevo producto disponible',
            message: `Se agregó "${row.name || 'un producto'}" a la tienda${precio}.`,
            type: 'product',
          });
        }
      );
    }

    channel.subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [role, variant]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const markAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const clearAll = () => {
    setNotifications([]);
  };

  const toggleItemRead = (id) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: !n.read } : n))
    );
  };

  const isFloating = variant === 'floating';

  return (
    <div
      ref={dropdownRef}
      style={
        isFloating
          ? {
              position: 'fixed',
              right: '24px',
              bottom: '92px', // Justo encima del botón flotante de WhatsApp
              zIndex: 1050,
            }
          : { position: 'relative', display: 'inline-block' }
      }
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        title="Notificaciones"
        aria-label="Notificaciones"
        style={
          isFloating
            ? {
                position: 'relative',
                width: '52px',
                height: '52px',
                borderRadius: '50%',
                background: '#1d2430',
                color: '#c8a874',
                border: '1px solid #c8a874',
                boxShadow: '0 8px 20px rgba(0, 0, 0, 0.55)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.15rem',
              }
            : {
                position: 'relative',
                background: '#1d2430',
                color: '#fff',
                border: '1px solid #4b576b',
                borderRadius: '8px',
                padding: '8px 12px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontWeight: 'bold',
              }
        }
      >
        <i className="fa-solid fa-bell"></i>
        {!isFloating && <span style={{ fontSize: '0.85rem' }}>Avisos</span>}

        {unreadCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: '-4px',
              right: '-4px',
              minWidth: '20px',
              height: '20px',
              padding: '0 5px',
              borderRadius: '999px',
              background: '#e5484d',
              color: '#fff',
              fontSize: '0.72rem',
              fontWeight: 'bold',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 0 0 2px #10141b',
            }}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          style={{
            position: 'absolute',
            right: 0,
            ...(isFloating
              ? { bottom: 'calc(100% + 10px)' }
              : { top: 'calc(100% + 8px)' }),
            width: '330px',
            maxWidth: '90vw',
            background: '#1d2430',
            border: '1px solid #4b576b',
            borderRadius: '12px',
            boxShadow: '0 12px 28px rgba(0, 0, 0, 0.65)',
            zIndex: 1100,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '0.85rem 1rem',
              background: '#10141b',
              borderBottom: '1px solid #333d4d',
            }}
          >
            <strong style={{ color: '#fff', fontSize: '0.9rem' }}>
              Notificaciones {unreadCount > 0 ? `(${unreadCount})` : ''}
            </strong>
            <div style={{ display: 'flex', gap: '10px' }}>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#c8a874',
                    cursor: 'pointer',
                    fontSize: '0.75rem',
                    fontWeight: 'bold',
                  }}
                >
                  Marcar leídas
                </button>
              )}
              {notifications.length > 0 && (
                <button
                  type="button"
                  onClick={clearAll}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#aab2c0',
                    cursor: 'pointer',
                    fontSize: '0.75rem',
                  }}
                >
                  Limpiar
                </button>
              )}
            </div>
          </div>

          <div style={{ maxHeight: '320px', overflowY: 'auto' }}>
            {notifications.length === 0 ? (
              <div style={{ padding: '2rem 1rem', textAlign: 'center', color: '#8892a2', fontSize: '0.85rem' }}>
                No hay notificaciones recientes.
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => toggleItemRead(n.id)}
                  style={{
                    padding: '0.8rem 1rem',
                    borderBottom: '1px solid #2b3442',
                    background: n.read ? 'transparent' : 'rgba(200, 168, 116, 0.08)',
                    cursor: 'pointer',
                    display: 'flex',
                    gap: '10px',
                    alignItems: 'flex-start',
                  }}
                >
                  <span
                    style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      marginTop: '6px',
                      flexShrink: 0,
                      background: n.read ? 'transparent' : '#e5484d',
                      border: n.read ? '1px solid #4b576b' : 'none',
                    }}
                  />
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                      <strong style={{ color: '#fff', fontSize: '0.85rem' }}>{n.title}</strong>
                      <span style={{ color: '#8892a2', fontSize: '0.72rem' }}>{n.createdAt}</span>
                    </div>
                    <p style={{ color: '#aab2c0', margin: '4px 0 0 0', fontSize: '0.8rem', lineHeight: 1.35 }}>
                      {n.message}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}