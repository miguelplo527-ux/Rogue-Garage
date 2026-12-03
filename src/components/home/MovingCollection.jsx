import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../config/routes';
import './MovingCollection.css';

/* =====================================================================
   Colección en movimiento (arrastrar + inercia + expandir).
   - Desktop (>= 768px): pista horizontal con arrastre, inercia, parallax y bucle infinito.
   - Móvil (< 768px): lista vertical con scroll nativo.
   Un solo reloj de animación (requestAnimationFrame) que se pausa si la sección
   no está visible o la pestaña está oculta.
   ===================================================================== */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clamp01 = (v) => clamp(v, 0, 1);
const lerp = (a, b, t) => a + (b - a) * t;
const easeOutQuart = (p) => 1 - Math.pow(1 - clamp01(p), 4);
const easeInOutQuart = (p) => {
  const x = clamp01(p);
  return x < 0.5 ? 8 * x ** 4 : 1 - Math.pow(-2 * x + 2, 4) / 2;
};

const OFFSET_Y = [-7, 7, 0]; // desfase vertical (%) de cada tarjeta: -7, +7, 0
const MIN_ITEMS = 6;
const FALLBACK_IMG = '/images/coleccion/txl.svg';
const TIMING = {
  desktop: { expand: 1400, veilDelay: 1000, veilDur: 1000 },
  mobile: { expand: 1000, veilDelay: 450, veilDur: 800, sibDur: 350, sibStagger: 30 },
};
const totalTime = (t) => Math.max(t.expand, t.veilDelay + t.veilDur);
const prefersReduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export default function MovingCollection({ items }) {
  const rootRef = useRef(null);
  const trackRef = useRef(null);
  const cloneRef = useRef(null);
  const cloneImgRef = useRef(null);
  const veilRef = useRef(null);
  const backRef = useRef(null);
  const cardEls = useRef([]);
  const maskEls = useRef([]);
  const imgEls = useRef([]);
  const nameEls = useRef([]);
  const S = useRef(null);

  const [mobile, setMobile] = useState(false);
  const [phase, setPhase] = useState('idle'); // idle | opening | open | closing
  const [selected, setSelected] = useState(null);
  const [autoplay, setAutoplay] = useState(true);

  // Mínimo 6 elementos (si hay menos se repiten); el bucle usa 3 copias
  const base = useMemo(() => {
    if (!items?.length) return [];
    let out = [...items];
    while (out.length < MIN_ITEMS) out = [...out, ...items];
    return out;
  }, [items]);
  const n = base.length;

  const list = useMemo(
    () =>
      mobile
        ? base.map((it, k) => ({ it, copy: 1, i: k }))
        : [0, 1, 2].flatMap((copy) => base.map((it, k) => ({ it, copy, i: copy * n + k }))),
    [base, mobile, n]
  );

  if (!S.current) {
    S.current = {
      W: 0, H: 0, cardW: 0, cardH: 0, gap: 0, cycle: 0, n: 0,
      target: 0, offset: 0, velocity: 0, dragging: false, lastX: 0, lastT: 0, moved: 0, stopped: false,
      T: 0, dir: 0, total: 0, sel: null, shifts: [], list: [],
      running: false, raf: 0, last: 0, visible: true, mobile: false, noFocusShift: false,
    };
  }
  S.current.list = list;
  S.current.autoplay = autoplay;
  S.current.n = n;
  cardEls.current.length = list.length;

  /* ---------- Geometría ---------- */
  const measure = () => {
    const root = rootRef.current;
    const s = S.current;
    if (!root) return;
    s.W = root.clientWidth;
    s.H = root.clientHeight;
    const isMobile = s.W < 768;
    s.mobile = isMobile;
    root.style.setProperty('--mc-geo', `${Math.min(s.W, 1480)}px`);
    root.style.setProperty('--mc-w', `${s.W}px`);
    if (!isMobile) {
      s.cardH = 0.47 * s.H;
      s.cardW = 0.75 * s.cardH;
      s.gap = s.cardW * (0.03 / 0.22);
      s.cycle = (s.cardW + s.gap) * s.n;
      root.style.setProperty('--mc-cw', `${s.cardW}px`);
      root.style.setProperty('--mc-gap', `${s.gap}px`);
    }
    setMobile((prev) => (prev === isMobile ? prev : isMobile));
  };

  /* ---------- Pintado de cada fotograma ---------- */
  const render = () => {
    const s = S.current;
    if (!rootRef.current || !s.W) return;
    const tm = s.mobile ? TIMING.mobile : TIMING.desktop;
    const e = easeOutQuart(s.T / tm.expand);
    const sel = s.sel;

    if (!s.mobile && s.cycle > 0) {
      const u = s.cardW + s.gap;
      const wrapped = ((s.offset % s.cycle) + s.cycle) % s.cycle;
      const start = -s.cycle - wrapped + 0.27 * s.W;
      if (trackRef.current) trackRef.current.style.transform = `translate3d(${start}px,0,0)`;
      cardEls.current.forEach((card, i) => {
        if (!card) return;
        const cx = i * u + start + s.cardW / 2;
        const shift = clamp(-0.25 * (cx - s.W / 2), -0.45 * s.cardW, 0.45 * s.cardW);
        s.shifts[i] = shift;
        if (imgEls.current[i]) imgEls.current[i].style.transform = `translate3d(${shift}px,0,0)`;
        const dx = sel ? (i < sel.i ? -1 : i > sel.i ? 1 : 0) * 0.5 * s.W * e : 0;
        card.style.transform = `translate3d(${dx}px,${OFFSET_Y[i % 3]}%,0)`;
      });
    } else if (s.mobile && sel) {
      let order = 0;
      cardEls.current.forEach((card, i) => {
        if (!card || i === sel.i) return;
        const p = clamp01((s.T - order * tm.sibStagger) / tm.sibDur);
        order += 1;
        card.style.opacity = String(1 - p);
        card.style.transform = `translate3d(0,${20 * p}px,0)`;
      });
    }

    const clone = cloneRef.current;
    const veil = veilRef.current;
    if (!clone || !veil) return;
    if (sel && s.T > 0) {
      const r = sel.rect;
      const t = { l: 0.075 * s.W, t: 0.19 * s.H, w: 0.85 * s.W, h: 0.61 * s.H };
      clone.style.display = 'block';
      clone.style.left = `${lerp(r.l, t.l, e)}px`;
      clone.style.top = `${lerp(r.t, t.t, e)}px`;
      clone.style.width = `${lerp(r.w, t.w, e)}px`;
      clone.style.height = `${lerp(r.h, t.h, e)}px`;
      const img = cloneImgRef.current;
      const ratio = s.mobile ? 1 : 2 - e; // la imagen pasa de 200% a 100% del ancho
      img.style.width = `${ratio * 100}%`;
      img.style.left = `${-((ratio - 1) / 2) * 100}%`;
      img.style.transform = `translate3d(${sel.shift * (1 - e)}px,0,0)`;
      const v = easeInOutQuart((s.T - tm.veilDelay) / tm.veilDur);
      veil.style.transform = `translate3d(${(1 - v) * 101}%,0,0)`;
    } else {
      clone.style.display = 'none';
      veil.style.transform = 'translate3d(101%,0,0)';
    }
  };

  /* ---------- Reloj único ---------- */
  const finishTransition = () => {
    const s = S.current;
    if (s.dir > 0) {
      s.dir = 0;
      setPhase('open');
    } else {
      s.dir = 0;
      s.sel = null;
      cardEls.current.forEach((card, i) => {
        if (card) card.style.opacity = '';
        if (maskEls.current[i]) maskEls.current[i].style.visibility = '';
        if (nameEls.current[i]) nameEls.current[i].style.opacity = '';
      });
      setPhase('idle');
    }
  };

  const tick = (now) => {
    const s = S.current;
    const dt = Math.min(64, Math.max(1, now - (s.last || now - 16)));
    s.last = now;
    let active = false;

    if (s.dir !== 0) {
      s.T = clamp(s.T + s.dir * dt, 0, s.total);
      active = true;
      if ((s.dir > 0 && s.T >= s.total) || (s.dir < 0 && s.T <= 0)) finishTransition();
    }

    if (!s.sel && !s.mobile) {
      if (!s.dragging) {
        if (Math.abs(s.velocity) > 0.005) {
          s.target += s.velocity * clamp(dt, 8, 32) * 1.7;
          s.velocity *= Math.pow(0.91, dt / 16.667);
          active = true;
        } else {
          s.velocity = 0;
        }
      } else {
        active = true;
      }
      const diff = s.target - s.offset;
      if (Math.abs(diff) > 0.05) {
        s.offset += diff * (1 - Math.pow(1 - 0.18, dt / 16.667));
        active = true;
      } else {
        s.offset = s.target;
      }
    }

    render();
    if (active && s.visible && !document.hidden) {
      s.raf = requestAnimationFrame(tick);
    } else {
      s.running = false;
    }
  };

  const kick = () => {
    const s = S.current;
    if (s.running || !s.visible || document.hidden) return;
    s.running = true;
    s.last = performance.now();
    s.raf = requestAnimationFrame(tick);
  };

  /* ---------- Montaje ---------- */
  useEffect(() => {
    const s = S.current;
    const root = rootRef.current;
    measure();
    render();
    const ro = new ResizeObserver(() => { measure(); render(); kick(); });
    ro.observe(root);
    const io = new IntersectionObserver(([entry]) => {
      s.visible = entry.isIntersecting;
      if (s.visible) kick();
    });
    io.observe(root);
    const onVis = () => { if (!document.hidden) kick(); };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelAnimationFrame(s.raf);
      s.running = false;
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const s = S.current;
    s.n = n;
    measure();
    render();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, mobile]);

  // Avance automático: una tarjeta cada 2,5 s (se detiene al arrastrar, al abrir una imagen,
  // al navegar con teclado, si la sección no se ve o si el usuario prefiere menos movimiento)
  useEffect(() => {
    const id = setInterval(() => {
      const s = S.current;
      if (!s.autoplay || s.mobile || s.sel || s.dragging || !s.visible || document.hidden || prefersReduced()) return;
      const a = document.activeElement;
      if (rootRef.current?.contains(a) && a.matches?.(':focus-visible')) return;
      s.target += s.cardW + s.gap;
      kick();
    }, 2500);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Foco: al abrir va a "Volver"; al cerrar regresa a la tarjeta
  const lastSel = useRef(null);
  useEffect(() => {
    if (phase === 'open') {
      lastSel.current = selected;
      backRef.current?.focus({ preventScroll: true });
    }
    if (phase === 'idle' && lastSel.current) {
      const s = S.current;
      const baseIdx = lastSel.current.i % s.n;
      const el = cardEls.current[s.mobile ? baseIdx : s.n + baseIdx];
      s.noFocusShift = true;
      el?.focus({ preventScroll: true });
      s.noFocusShift = false;
      lastSel.current = null;
    }
  }, [phase, selected]);

  /* ---------- Arrastre (desktop) ---------- */
  function onMove(e) {
    const s = S.current;
    if (!s.dragging) return;
    const dx = s.lastX - e.clientX;
    const dtm = Math.max(8, e.timeStamp - s.lastT);
    s.target += dx;
    s.velocity = 0.65 * s.velocity + (0.35 * dx) / dtm;
    s.moved += Math.abs(dx);
    s.lastX = e.clientX;
    s.lastT = e.timeStamp;
    kick();
  }
  function onUp() {
    const s = S.current;
    if (!s.dragging) return;
    s.dragging = false;
    trackRef.current?.classList.remove('is-dragging');
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    if (s.moved < 3 && s.stopped) { s.velocity = 0; s.target = s.offset; } // un toque frena la inercia
    kick();
  }
  const onPointerDown = (e) => {
    const s = S.current;
    if (s.mobile || s.sel || (e.button !== undefined && e.button !== 0)) return;
    s.dragging = true;
    s.moved = 0;
    s.stopped = Math.abs(s.velocity) > 0.15;
    s.lastX = e.clientX;
    s.lastT = e.timeStamp;
    trackRef.current?.classList.add('is-dragging');
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    kick();
  };

  /* ---------- Abrir / cerrar ---------- */
  const open = (i) => {
    const s = S.current;
    const root = rootRef.current;
    const mask = maskEls.current[i];
    if (!root || !mask || s.sel) return;
    const rr = root.getBoundingClientRect();
    const mr = mask.getBoundingClientRect();
    const entry = s.list[i];
    s.sel = {
      i,
      rect: { l: mr.left - rr.left, t: mr.top - rr.top, w: mr.width, h: mr.height },
      shift: s.mobile ? 0 : s.shifts[i] || 0,
    };
    if (cloneImgRef.current) cloneImgRef.current.src = entry.it.image;
    mask.style.visibility = 'hidden';
    if (nameEls.current[i]) nameEls.current[i].style.opacity = '0';
    setSelected({ item: entry.it, i });
    s.total = totalTime(s.mobile ? TIMING.mobile : TIMING.desktop);
    if (prefersReduced()) {
      s.T = s.total;
      s.dir = 0;
      render();
      setPhase('open');
    } else {
      s.dir = 1;
      setPhase('opening');
      kick();
    }
  };

  const close = () => {
    const s = S.current;
    if (!s.sel || s.dir < 0) return;
    if (prefersReduced()) {
      s.T = 0;
      s.dir = -1;
      finishTransition();
      render();
    } else {
      s.dir = -1;
      setPhase('closing');
      kick();
    }
  };

  const onCardClick = (i) => {
    const s = S.current;
    if (s.sel || s.moved > 6 || s.stopped) { s.stopped = false; return; }
    if (!s.mobile && Math.abs(s.velocity) > 0.15) return;
    open(i);
  };

  /* ---------- Teclado y botones ---------- */
  const move = (dir) => {
    const s = S.current;
    if (s.sel) return;
    if (s.mobile) {
      const a = cardEls.current[0];
      const b = cardEls.current[1];
      const step = a && b ? b.offsetTop - a.offsetTop : 300;
      trackRef.current?.scrollBy({ top: dir * step, behavior: prefersReduced() ? 'auto' : 'smooth' });
    } else {
      s.target += dir * (s.cardW + s.gap);
      kick();
    }
  };

  const onKeyDown = (e) => {
    const s = S.current;
    if (s.sel) {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      return;
    }
    const next = s.mobile ? ['ArrowDown', 'ArrowRight'] : ['ArrowRight'];
    const prev = s.mobile ? ['ArrowUp', 'ArrowLeft'] : ['ArrowLeft'];
    if (next.includes(e.key)) { e.preventDefault(); move(1); }
    if (prev.includes(e.key)) { e.preventDefault(); move(-1); }
  };

  // Al enfocar con teclado una tarjeta, se trae a la vista
  const onCardFocus = (e, i) => {
    const s = S.current;
    if (s.mobile || s.sel || s.noFocusShift || !e.currentTarget.matches(':focus-visible')) return;
    const u = s.cardW + s.gap;
    const wrapped = ((s.offset % s.cycle) + s.cycle) % s.cycle;
    const b = i % s.n;
    let best = null;
    for (let k = 0; k < 3; k += 1) {
      const d = (b + s.n * k) * u - s.cycle - wrapped;
      if (best === null || Math.abs(d) < Math.abs(best)) best = d;
    }
    s.target += best;
    kick();
  };

  const idle = phase === 'idle';

  return (
    <section
      ref={rootRef}
      className="mc"
      data-open={phase !== 'idle'}
      aria-roledescription="carrusel"
      aria-label="Colección de camionetas de alta gama. Usa las flechas del teclado para moverte."
      tabIndex={0}
      onKeyDown={onKeyDown}
    >
      <h2 className="mc-title">Colección</h2>

      <div
        ref={trackRef}
        className={`mc-track${mobile ? ' is-list' : ''}`}
        onPointerDown={onPointerDown}
        aria-hidden={!idle}
      >
        {list.map(({ it, copy, i }) => (
          <button
            key={`${copy}-${i}`}
            type="button"
            ref={(el) => { cardEls.current[i] = el; }}
            className="mc-card"
            tabIndex={copy === 1 && idle ? 0 : -1}
            aria-hidden={copy !== 1 ? true : undefined}
            aria-label={`Ver ${it.name}`}
            aria-expanded={selected?.i === i && phase !== 'idle'}
            draggable={false}
            onClick={() => onCardClick(i)}
            onFocus={(e) => onCardFocus(e, i)}
          >
            <span ref={(el) => { maskEls.current[i] = el; }} className="mc-mask">
              <img
                ref={(el) => { imgEls.current[i] = el; }}
                className="mc-img"
                src={it.image}
                alt=""
                draggable={false}
                loading="lazy"
                onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = FALLBACK_IMG; }}
              />
            </span>
            <span ref={(el) => { nameEls.current[i] = el; }} className="mc-name">{it.name}</span>
          </button>
        ))}
      </div>

      <div ref={cloneRef} className="mc-clone" aria-hidden="true">
        <img ref={cloneImgRef} alt="" draggable={false} />
      </div>
      <div ref={veilRef} className="mc-veil" aria-hidden="true" />

      <div className={`mc-panel${phase === 'open' ? ' is-visible' : ''}`} aria-hidden={phase !== 'open'}>
        <div>
          <h3>{selected?.item.name}</h3>
          {selected?.item.caption && <p>{selected.item.caption}</p>}
        </div>
        <div className="mc-actions">
          <Link
            className="mc-btn mc-btn-solid"
            tabIndex={phase === 'open' ? 0 : -1}
            to={`${ROUTES.CATALOG}?q=${encodeURIComponent(selected?.item.name || '')}`}
          >
            Ver en el catálogo
          </Link>
          <button ref={backRef} type="button" className="mc-btn mc-btn-line" tabIndex={phase === 'open' ? 0 : -1} onClick={close}>
            Volver a la colección
          </button>
        </div>
      </div>

      <div className="mc-controls" style={{ visibility: idle ? 'visible' : 'hidden' }}>
        {!mobile && (
          <button
            type="button"
            className="mc-ctl"
            aria-pressed={!autoplay}
            aria-label={autoplay ? 'Pausar el movimiento automático' : 'Reanudar el movimiento automático'}
            onClick={() => setAutoplay((a) => !a)}
          >
            <i className={`fa-solid ${autoplay ? 'fa-pause' : 'fa-play'}`} aria-hidden="true" />
          </button>
        )}
        <button type="button" className="mc-ctl" aria-label="Anterior" onClick={() => move(-1)}>
          <i className={`fa-solid ${mobile ? 'fa-chevron-up' : 'fa-chevron-left'}`} aria-hidden="true" />
        </button>
        <button type="button" className="mc-ctl" aria-label="Siguiente" onClick={() => move(1)}>
          <i className={`fa-solid ${mobile ? 'fa-chevron-down' : 'fa-chevron-right'}`} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}