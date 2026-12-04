import { useEffect, useRef } from 'react';
import toast from 'react-hot-toast';

const IDLE_MS = 30 * 60 * 1000;  // 30 min sin actividad
const MAX_MS = 120 * 60 * 1000;  // 120 min como máximo desde que se inició sesión
const CHECK_MS = 15 * 1000;      // cada cuánto se revisa
const WRITE_MS = 15 * 1000;      // cada cuánto se guarda la actividad

const SID_KEY = 'rg_session_id';
const START_KEY = 'rg_session_start';
const ACTIVITY_KEY = 'rg_last_activity';

const read = (k) => { try { return Number(localStorage.getItem(k)) || 0; } catch { return 0; } };
const write = (k, v) => { try { localStorage.setItem(k, String(v)); } catch { /* sin almacenamiento */ } };

// Cada inicio de sesión de Supabase trae un session_id dentro del JWT
function sessionIdOf(session) {
  try {
    const payload = session.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(payload));
    return String(claims.session_id || session.user?.id || 'sesion');
  } catch {
    return String(session?.user?.id || 'sesion');
  }
}

/** Llamar cuando hay una sesión: si es un inicio de sesión nuevo, arranca los relojes. */
export function markSession(session) {
  if (!session?.access_token) return;
  const sid = sessionIdOf(session);
  let stored = null;
  try { stored = localStorage.getItem(SID_KEY); } catch { /* ignorar */ }
  if (stored !== sid) {
    const now = Date.now();
    try { localStorage.setItem(SID_KEY, sid); } catch { /* ignorar */ }
    write(START_KEY, now);
    write(ACTIVITY_KEY, now);
  }
}

export function clearSessionClock() {
  try {
    localStorage.removeItem(SID_KEY);
    localStorage.removeItem(START_KEY);
    localStorage.removeItem(ACTIVITY_KEY);
  } catch { /* ignorar */ }
}

/** Vigila inactividad y duración máxima. Devuelve una función para detenerlo. */
export function startSessionWatcher(onExpire) {
  let expired = false;
  let lastWrite = 0;

  const check = () => {
    if (expired) return;
    const now = Date.now();
    const start = read(START_KEY);
    const activity = read(ACTIVITY_KEY);
    if (start && now - start > MAX_MS) {
      expired = true;
      onExpire('Tu sesión llegó al límite de 120 minutos y se cerró por seguridad. Inicia sesión de nuevo.');
    } else if (activity && now - activity > IDLE_MS) {
      expired = true;
      onExpire('Tu sesión se cerró por 30 minutos de inactividad.');
    }
  };

  const onActivity = () => {
    const now = Date.now();
    if (now - lastWrite < WRITE_MS) return;
    lastWrite = now;
    check();                       // un movimiento tardío no "revive" una sesión vencida
    if (!expired) write(ACTIVITY_KEY, now);
  };

  const onVisible = () => { if (document.visibilityState === 'visible') check(); };

  const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'];
  events.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));
  document.addEventListener('visibilitychange', onVisible);
  const timer = setInterval(check, CHECK_MS);
  check();                         // por si el navegador estuvo cerrado mucho tiempo

  return () => {
    events.forEach((e) => window.removeEventListener(e, onActivity));
    document.removeEventListener('visibilitychange', onVisible);
    clearInterval(timer);
  };
}

export function useSessionTimeout(user, logout) {
  const logoutRef = useRef(logout);
  logoutRef.current = logout;

  useEffect(() => {
    if (!user) return undefined;
    return startSessionWatcher(async (message) => {
      clearSessionClock();
      await logoutRef.current();
      toast.error(message, { duration: 6000 });
    });
  }, [user]);
}