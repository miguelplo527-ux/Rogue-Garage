import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { supabase } from '../../services/supabaseClient';
import { useAuth } from '../../hooks/useAuth';
import { formatMoney } from '../../utils/formatters';
import { store, timeAgo } from '../../utils/notifyUtils';
import { ROUTES } from '../../config/routes';

/* =====================================================================
   Novedades para el cliente: avisa de productos nuevos que aún no ha visto.
   - Campana discreta en el menú con un punto dorado (sin números ni sonido).
   - Cada cliente tiene su propia "última vez que miró" en su navegador.
   - Se actualiza en vivo (Supabase Realtime) y cada 60 s como respaldo.
   ===================================================================== */

const POLL_MS = 60 * 1000;
const SESSION_FLAG = 'rg_news_hint_shown';

const CSS = `
@keyframes rgnbIn { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
@keyframes rgnbToast { from { opacity: 0; transform: translateX(14px); } to { opacity: 1; transform: none; } }
@keyframes rgnbPulse { 0% { box-shadow: 0 0 0 0 rgba(200,168,116,.55); } 100% { box-shadow: 0 0 0 8px rgba(200,168,116,0); } }
.rgnb-wrap { position: relative; display: inline-flex; }
.rgnb-btn { position: relative; width: 38px; height: 38px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center;
  background: transparent; border: 1px solid transparent; color: var(--muted, #aab2c0); cursor: pointer; font-size: 1rem; transition: color .2s, border-color .2s, background .2s; }
.rgnb-btn:hover, .rgnb-btn[aria-expanded="true"] { color: var(--accent, #c8a874); border-color: var(--border, #4b576b); background: rgba(200,168,116,.06); }
.rgnb-dot { position: absolute; top: 7px; right: 8px; width: 8px; height: 8px; border-radius: 50%; background: var(--accent, #c8a874);
  border: 2px solid var(--header-bg, #1a212c); animation: rgnbPulse 1.6s ease-out 3; }
.rgnb-panel { position: absolute; top: calc(100% + 10px); right: 0; width: 340px; background: var(--surface, #1d2430); border: 1px solid var(--border, #4b576b);
  border-radius: 14px; box-shadow: 0 18px 50px rgba(0,0,0,.5); z-index: 1200; overflow: hidden; animation: rgnbIn .18s ease-out; text-align: left; }
.rgnb-head { display: flex; justify-content: space-between; align-items: baseline; padding: 14px 16px 10px; }
.rgnb-head strong { font-family: var(--font-display, inherit); font-size: 1.15rem; color: var(--text, #f2efe8); letter-spacing: .3px; }
.rgnb-head span { font-size: .75rem; color: var(--accent, #c8a874); font-weight: 600; }
.rgnb-list { max-height: 330px; overflow-y: auto; }
.rgnb-item { display: flex; gap: 12px; align-items: center; padding: 10px 16px; text-decoration: none; color: inherit; border-top: 1px solid rgba(75,87,107,.45); transition: background .15s; }
.rgnb-item:hover { background: rgba(200,168,116,.06); }
.rgnb-img { width: 50px; height: 50px; border-radius: 8px; object-fit: cover; background: var(--bg-deep, #10141b); flex-shrink: 0; border: 1px solid rgba(75,87,107,.6); }
.rgnb-name { font-size: .9rem; font-weight: 600; color: var(--text, #f2efe8); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rgnb-meta { font-size: .76rem; color: var(--muted, #aab2c0); margin-top: 2px; }
.rgnb-tag { color: var(--accent, #c8a874); font-weight: 700; }
.rgnb-empty { padding: 26px 18px 30px; text-align: center; color: var(--muted, #aab2c0); font-size: .88rem; border-top: 1px solid rgba(75,87,107,.45); }
.rgnb-empty i { display: block; font-size: 1.4rem; color: var(--border, #4b576b); margin-bottom: 8px; }
.rgnb-foot { display: block; text-align: center; padding: 11px; font-size: .82rem; font-weight: 600; color: var(--accent, #c8a874); text-decoration: none;
  border-top: 1px solid rgba(75,87,107,.45); background: rgba(0,0,0,.12); }
.rgnb-foot:hover { color: var(--accent-hover, #dcbf8c); }
.rgnb-toast { display: flex; gap: 12px; align-items: center; max-width: 330px; background: var(--surface, #1d2430); border: 1px solid var(--border, #4b576b);
  border-left: 3px solid var(--accent, #c8a874); border-radius: 10px; padding: 10px 14px; box-shadow: 0 10px 30px rgba(0,0,0,.45); cursor: pointer; animation: rgnbToast .25s ease-out; }
.rgnb-toast .t1 { font-size: .74rem; color: var(--accent, #c8a874); font-weight: 700; letter-spacing: .06em; text-transform: uppercase; }
.rgnb-toast .t2 { font-size: .9rem; color: var(--text, #f2efe8); font-weight: 600; margin-top: 1px; }
@media (max-width: 760px) { .rgnb-panel { position: fixed; top: 76px; left: 12px; right: 12px; width: auto; } }
`;

function NewToast({ id, title, text, image, onClick }) {
  return (
    <div className="rgnb-toast" role="status" onClick={() => { toast.dismiss(id); onClick(); }}>
      {image && <img className="rgnb-img" src={image} alt="" style={{ width: 42, height: 42 }} />}
      <div>
        <div className="t1">{title}</div>
        <div className="t2">{text}</div>
      </div>
    </div>
  );
}

export default function NewArrivalsBell() {
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);

  const rootRef = useRef(null);
  const openRef = useRef(false);
  const knownRef = useRef(null);       // null = primera carga todavía
  const seenRef = useRef(0);
  const actionsRef = useRef({});
  const key = user ? `rg_seen_news_${user.id}` : null;
  openRef.current = open;

  // Al abrir se marcan como vistas (el punto desaparece); la lista queda visible mientras se lee
  const openPanel = useCallback(() => {
    seenRef.current = Date.now();
    if (key) store.set(key, seenRef.current);
    setOpen(true);
  }, [key]);
  actionsRef.current = { navigate, openPanel };

  const load = useCallback(async () => {
    if (!key || openRef.current) return;                    // no se refresca mientras se está leyendo
    if (!seenRef.current) {
      const saved = Number(store.get(key));
      if (saved) seenRef.current = saved;
      else { seenRef.current = Date.now(); store.set(key, seenRef.current); }   // primera visita: sin avalancha de avisos
    }

    const { data, error } = await supabase
      .from('products')
      .select('id, name, image_url, sale_price, category, created_at')
      .eq('is_active', true)
      .gt('stock', 0)
      .gt('created_at', new Date(seenRef.current).toISOString())
      .order('created_at', { ascending: false })
      .limit(8);
    if (error) { console.error('Novedades:', error.message); return; }

    const list = data || [];
    setItems(list);

    if (knownRef.current === null) {
      knownRef.current = new Set(list.map((p) => p.id));
      // Un solo aviso discreto por visita si hay novedades
      if (list.length && !sessionStorage.getItem(SESSION_FLAG)) {
        try { sessionStorage.setItem(SESSION_FLAG, '1'); } catch { /* ignorar */ }
        toast.custom((t) => (
          <NewToast id={t.id} title="Novedades" text={list.length === 1 ? `Llegó: ${list[0].name}` : `Hay ${list.length} productos nuevos`}
            image={list[0].image_url} onClick={() => actionsRef.current.openPanel()} />
        ), { duration: 6000, position: 'bottom-left' });
      }
      return;
    }

    const fresh = list.filter((p) => !knownRef.current.has(p.id));
    fresh.forEach((p) => knownRef.current.add(p.id));
    if (fresh[0]) {
      toast.custom((t) => (
        <NewToast id={t.id} title="Nuevo en Rogue Garage" text={fresh[0].name} image={fresh[0].image_url}
          onClick={() => actionsRef.current.navigate(`/producto/${fresh[0].id}`)} />
      ), { duration: 6000, position: 'bottom-left' });
    }
  }, [key]);

  useEffect(() => {
    if (!key || isAdmin) return undefined;
    seenRef.current = 0;
    knownRef.current = null;
    load();
    const poll = setInterval(load, POLL_MS);
    let pingTimer;
    const ping = () => { clearTimeout(pingTimer); pingTimer = setTimeout(load, 800); };
    const channel = supabase
      .channel('store-new-arrivals')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, ping)
      .subscribe();
    window.addEventListener('focus', load);
    return () => {
      clearInterval(poll);
      clearTimeout(pingTimer);
      window.removeEventListener('focus', load);
      supabase.removeChannel(channel);
    };
  }, [key, isAdmin, load]);

  // Cerrar con clic afuera o Escape
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggle = () => {
    if (open) {
      setOpen(false);
      setItems([]);
      return;
    }
    openPanel();
  };

  if (!user || isAdmin) return null;

  const hasNew = items.length > 0;
  return (
    <div className="rgnb-wrap" ref={rootRef}>
      <style>{CSS}</style>
      <button
        type="button"
        className="rgnb-btn"
        onClick={toggle}
        aria-expanded={open}
        aria-label={hasNew ? `Novedades: ${items.length} productos nuevos` : 'Novedades'}
        title="Novedades"
      >
        <i className="fa-regular fa-bell" />
        {hasNew && !open && <span className="rgnb-dot" />}
      </button>

      {open && (
        <div className="rgnb-panel" role="dialog" aria-label="Novedades">
          <div className="rgnb-head">
            <strong>Novedades</strong>
            {hasNew && <span>{items.length} {items.length === 1 ? 'nuevo' : 'nuevos'}</span>}
          </div>

          {hasNew ? (
            <div className="rgnb-list">
              {items.map((p) => (
                <Link key={p.id} to={`/producto/${p.id}`} className="rgnb-item" onClick={() => { setOpen(false); setItems([]); }}>
                  <img className="rgnb-img" src={p.image_url || ''} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="rgnb-name">{p.name}</div>
                    <div className="rgnb-meta">
                      <span className="rgnb-tag">Nuevo</span> · {formatMoney(p.sale_price)}
                    </div>
                    <div className="rgnb-meta">{[p.category, timeAgo(p.created_at)].filter(Boolean).join(' · ')}</div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rgnb-empty">
              <i className="fa-regular fa-circle-check" />
              Estás al día.<br />Te avisaremos cuando lleguen productos nuevos.
            </div>
          )}

          <Link to={ROUTES.CATALOG} className="rgnb-foot" onClick={() => setOpen(false)}>Ver todo el catálogo</Link>
        </div>
      )}
    </div>
  );
}