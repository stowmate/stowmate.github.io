// Zoom- und verschiebbarer Plan mit nummerierten Stauplätzen.
// Eigene Gestenerkennung mit Pointer Events (Maus, Finger, Stift):
//   tippen = Stauplatz setzen/öffnen, ziehen = verschieben, zwei Finger = zoomen,
//   Punkt lange drücken + ziehen = Stauplatz verschieben, Mausrad = zoomen.
import { h } from './ui.js';
import { clamp } from './util.js';

const TAP_SLOP = 10; // px Bewegung, ab der es kein Tippen mehr ist
const LONG_PRESS_MS = 450;
const PAN_MARGIN = 80; // so viel vom Plan bleibt mindestens sichtbar

export class PlanView {
  constructor({ onTapEmpty, onTapSpot, onDragSpot, spotLabel, spotClass }) {
    this.cb = { onTapEmpty, onTapSpot, onDragSpot };
    this.spotLabel = spotLabel || ((s) => `${s.no} ${s.name}`);
    this.spotClass = spotClass || (() => '');

    this.img = h('img', { class: 'plan-img', alt: '', draggable: 'false' });
    this.layer = h('div', { class: 'plan-markers' });
    this.stage = h('div', { class: 'plan-stage' }, this.img, this.layer);
    this.el = h('div', { class: 'plan-viewport', role: 'application' }, this.stage);

    this.s = 1;
    this.tx = 0;
    this.ty = 0;
    this.w = 1;
    this.h = 1;
    this.vw = 0;
    this.vh = 0;
    this.fitScale = 1;
    this.minS = 0.05;
    this.maxS = 4;
    this.needsFit = true;
    this.pointers = new Map();
    this.g = null; // aktuelle Geste
    this.spots = new Map();
    this.markers = new Map();
    this.hits = null;
    this.primary = null;
    this.ghost = null;

    for (const name of ['onDown', 'onMove', 'onUp', 'onCancel', 'onWheel', 'onKey']) this[name] = this[name].bind(this);
    const el = this.el;
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('pointerup', this.onUp);
    el.addEventListener('pointercancel', this.onCancel);
    el.addEventListener('wheel', this.onWheel, { passive: false });
    el.addEventListener('keydown', this.onKey);
    const prevent = (e) => e.preventDefault();
    el.addEventListener('gesturestart', prevent); // iOS: kein Seiten-Zoom
    el.addEventListener('contextmenu', prevent);
    el.addEventListener('dragstart', prevent);

    this.ro = new ResizeObserver(() => this.measure());
    this.ro.observe(el);
  }

  destroy() {
    this.ro.disconnect();
    clearTimeout(this.g?.timer);
    clearTimeout(this.animTimer);
  }

  // ------------------------------------------------------------ Inhalt

  show(level, url, spots) {
    this.w = level.w || 1000;
    this.h = level.h || 1000;
    this.stage.style.width = `${this.w}px`;
    this.stage.style.height = `${this.h}px`;
    if (this.img.getAttribute('src') !== url) this.img.src = url;
    this.el.setAttribute('aria-label', level.name);
    this.setSpots(spots);
    this.needsFit = true;
    this.measure();
  }

  setSpots(spots) {
    this.spots = new Map(spots.map((s) => [s.id, s]));
    this.markers = new Map();
    const els = spots.map((s) => {
      const m = this.makeMarker(s, this.spotClass(s));
      this.markers.set(s.id, m);
      return m;
    });
    this.layer.replaceChildren(...els);
    if (this.ghost) this.layer.append(this.ghost);
    this.applyHits();
  }

  makeMarker(s, extra = '') {
    return h(
      'div',
      {
        class: `marker ${extra}`.trim(),
        dataset: { id: s.id },
        role: 'button',
        tabindex: s.id ? '0' : null,
        'aria-label': s.id ? this.spotLabel(s) : null,
        style: { left: `${s.x * 100}%`, top: `${s.y * 100}%` },
      },
      h(
        'div',
        { class: 'marker-inner' },
        h('div', { class: 'marker-dot' }, String(s.no)),
        extra.includes('safety') ? h('div', { class: 'marker-badge', 'aria-hidden': 'true' }, '🛟') : null,
        s.name ? h('div', { class: 'marker-label' }, s.name) : null,
      ),
    );
  }

  /** Vorläufiger Punkt, solange der Name abgefragt wird. */
  showGhost(x, y, no) {
    this.hideGhost();
    this.ghost = this.makeMarker({ id: '', x, y, no, name: '' }, 'ghost');
    this.layer.append(this.ghost);
  }

  hideGhost() {
    this.ghost?.remove();
    this.ghost = null;
  }

  /** Suchtreffer blinken lassen. ids: Set oder null. */
  setHits(ids, primaryId = null) {
    this.hits = ids;
    this.primary = primaryId;
    this.applyHits();
  }

  applyHits() {
    this.el.classList.toggle('searching', !!this.hits);
    for (const [id, m] of this.markers) {
      m.classList.toggle('hit', !!this.hits?.has(id));
      m.classList.toggle('primary', !!this.hits && id === this.primary);
    }
  }

  setLabels(on) {
    this.el.classList.toggle('no-labels', !on);
  }

  setMoving(spotId) {
    for (const [id, m] of this.markers) m.classList.toggle('moving-src', id === spotId);
  }

  // ------------------------------------------------------------ Ansicht

  measure() {
    const r = this.el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    const changed = r.width !== this.vw || r.height !== this.vh;
    this.vw = r.width;
    this.vh = r.height;
    this.updateLimits();
    if (this.needsFit) {
      this.needsFit = false;
      this.fit(false);
    } else if (changed) {
      this.clampPan();
      this.apply();
    }
    return true;
  }

  updateLimits() {
    this.fitScale = Math.min(this.vw / this.w, this.vh / this.h) * 0.96;
    this.minS = this.fitScale * 0.6;
    this.maxS = Math.max(this.fitScale * 8, 2);
  }

  apply() {
    this.stage.style.transform = `translate(${this.tx}px, ${this.ty}px) scale(${this.s})`;
    // Punkte und Beschriftungen bleiben beim Zoomen gleich groß
    this.stage.style.setProperty('--inv', (1 / this.s).toFixed(5));
  }

  setView(s, tx, ty, animate = false) {
    this.s = s;
    this.tx = tx;
    this.ty = ty;
    this.clampPan();
    if (animate) {
      this.stage.classList.add('animate');
      clearTimeout(this.animTimer);
      this.animTimer = setTimeout(() => this.stage.classList.remove('animate'), 320);
    }
    this.apply();
  }

  clampPan() {
    const sw = this.w * this.s;
    const sh = this.h * this.s;
    const mx = Math.min(PAN_MARGIN, sw / 2);
    const my = Math.min(PAN_MARGIN, sh / 2);
    this.tx = clamp(this.tx, mx - sw, this.vw - mx);
    this.ty = clamp(this.ty, my - sh, this.vh - my);
  }

  fit(animate = true) {
    if (!this.vw) {
      this.needsFit = true;
      return;
    }
    this.updateLimits();
    const s = this.fitScale;
    this.setView(s, (this.vw - this.w * s) / 2, (this.vh - this.h * s) / 2, animate);
  }

  zoomStep(factor) {
    this.zoomAt(factor, this.vw / 2, this.vh / 2, true);
  }

  zoomAt(factor, cx, cy, animate = false) {
    const ns = clamp(this.s * factor, this.minS, this.maxS);
    const k = ns / this.s;
    this.setView(ns, cx - (cx - this.tx) * k, cy - (cy - this.ty) * k, animate);
  }

  screenOf(spot) {
    return { x: this.tx + spot.x * this.w * this.s, y: this.ty + spot.y * this.h * this.s };
  }

  /** Verschiebt nur, wenn der Punkt nicht gut sichtbar ist. */
  ensureVisible(spotId, margin = 56) {
    const spot = this.spots.get(spotId);
    if (!spot || !this.measure()) return;
    const p = this.screenOf(spot);
    if (p.x < margin || p.x > this.vw - margin || p.y < margin || p.y > this.vh - margin) this.centerOn(spot, false);
  }

  /** Holt einen Bildpunkt (0..1) in den oberen Bereich, bevor unten ein Sheet aufgeht. */
  revealTop(fx, fy, frac = 0.25) {
    if (!this.measure()) return;
    const y = this.ty + fy * this.h * this.s;
    if (y <= this.vh * 0.38) return;
    this.setView(this.s, this.tx, this.ty - (y - this.vh * frac), true);
  }

  /** Zentriert und zoomt bei Bedarf hinein. */
  focusSpot(spotId) {
    const spot = this.spots.get(spotId);
    if (!spot || !this.measure()) return;
    this.centerOn(spot, true);
  }

  centerOn(spot, zoom) {
    let s = this.s;
    if (zoom) s = clamp(Math.max(s, this.fitScale * 2.2), this.minS, this.maxS);
    this.setView(s, this.vw / 2 - spot.x * this.w * s, this.vh / 2 - spot.y * this.h * s, true);
  }

  // ------------------------------------------------------------ Gesten

  toLocal(clientX, clientY) {
    const r = this.rect || this.el.getBoundingClientRect();
    return { x: clientX - r.left, y: clientY - r.top };
  }

  toFraction(clientX, clientY) {
    const p = this.toLocal(clientX, clientY);
    return { x: (p.x - this.tx) / (this.w * this.s), y: (p.y - this.ty) / (this.h * this.s) };
  }

  onDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.g?.type === 'drag') return; // weiterer Finger während des Verschiebens
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      /* egal */
    }
    if (!this.pointers.size) this.rect = this.el.getBoundingClientRect();
    this.stage.classList.remove('animate');
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.pointers.size === 1) {
      const marker = e.target.closest?.('.marker:not(.ghost)') || null;
      this.g = { type: 'tap', id: e.pointerId, sx: e.clientX, sy: e.clientY, tx: this.tx, ty: this.ty, marker };
      if (marker && this.cb.onDragSpot) this.g.timer = setTimeout(() => this.startDrag(), LONG_PRESS_MS);
    } else if (this.pointers.size === 2) {
      clearTimeout(this.g?.timer);
      const [a, b] = [...this.pointers.values()];
      const m = this.toLocal((a.x + b.x) / 2, (a.y + b.y) / 2);
      this.g = { type: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, s0: this.s, m0: m, tx0: this.tx, ty0: this.ty };
      this.stage.classList.add('gesture');
    }
  }

  startDrag() {
    const g = this.g;
    if (!g || g.type !== 'tap' || !g.marker) return;
    const spot = this.spots.get(g.marker.dataset.id);
    if (!spot) return;
    g.type = 'drag';
    g.spot = spot;
    const p = this.screenOf(spot);
    const l = this.toLocal(g.sx, g.sy);
    g.ox = p.x - l.x;
    g.oy = p.y - l.y;
    g.marker.classList.add('dragging');
    navigator.vibrate?.(15);
  }

  onMove(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX;
    p.y = e.clientY;
    const g = this.g;
    if (!g) return;

    if (g.type === 'tap' && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > TAP_SLOP) {
      clearTimeout(g.timer);
      g.type = 'pan';
      this.stage.classList.add('gesture');
    }

    if (g.type === 'pan' && e.pointerId === g.id) {
      this.tx = g.tx + (e.clientX - g.sx);
      this.ty = g.ty + (e.clientY - g.sy);
      this.clampPan();
      this.apply();
    } else if (g.type === 'drag' && e.pointerId === g.id) {
      const l = this.toLocal(e.clientX, e.clientY);
      g.fx = clamp((l.x + g.ox - this.tx) / (this.w * this.s), 0, 1);
      g.fy = clamp((l.y + g.oy - this.ty) / (this.h * this.s), 0, 1);
      g.marker.style.left = `${g.fx * 100}%`;
      g.marker.style.top = `${g.fy * 100}%`;
    } else if (g.type === 'pinch' && this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const m = this.toLocal((a.x + b.x) / 2, (a.y + b.y) / 2);
      const ns = clamp((g.s0 * d) / g.d0, this.minS, this.maxS);
      // Der Bildpunkt unter der Fingermitte bleibt unter der Fingermitte
      this.s = ns;
      this.tx = m.x - ((g.m0.x - g.tx0) / g.s0) * ns;
      this.ty = m.y - ((g.m0.y - g.ty0) / g.s0) * ns;
      this.clampPan();
      this.apply();
    }
  }

  onUp(e) {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.delete(e.pointerId);
    const g = this.g;
    if (!g) return;

    if (g.type === 'tap' && e.pointerId === g.id) {
      clearTimeout(g.timer);
      this.endGesture();
      if (g.marker) {
        this.cb.onTapSpot?.(g.marker.dataset.id);
      } else {
        const f = this.toFraction(e.clientX, e.clientY);
        if (f.x >= 0 && f.x <= 1 && f.y >= 0 && f.y <= 1) this.cb.onTapEmpty?.(f.x, f.y);
      }
    } else if (g.type === 'drag' && e.pointerId === g.id) {
      g.marker.classList.remove('dragging');
      this.endGesture();
      if (g.fx != null) this.cb.onDragSpot?.(g.spot.id, g.fx, g.fy);
    } else if (g.type === 'pinch' && this.pointers.size === 1) {
      // mit dem verbleibenden Finger weiter verschieben
      const [id, p] = [...this.pointers.entries()][0];
      this.g = { type: 'pan', id, sx: p.x, sy: p.y, tx: this.tx, ty: this.ty };
    } else if (!this.pointers.size) {
      this.endGesture();
    }
  }

  onCancel(e) {
    this.pointers.delete(e.pointerId);
    const g = this.g;
    if (g?.type === 'drag') {
      g.marker.classList.remove('dragging');
      g.marker.style.left = `${g.spot.x * 100}%`;
      g.marker.style.top = `${g.spot.y * 100}%`;
    }
    clearTimeout(g?.timer);
    if (!this.pointers.size) this.endGesture();
  }

  endGesture() {
    this.g = null;
    this.rect = null;
    this.stage.classList.remove('gesture');
  }

  onWheel(e) {
    e.preventDefault();
    const r = this.el.getBoundingClientRect();
    const unit = e.deltaMode === 1 ? 0.05 : 0.0015;
    this.stage.classList.remove('animate');
    this.zoomAt(Math.exp(-e.deltaY * unit), e.clientX - r.left, e.clientY - r.top);
  }

  onKey(e) {
    const marker = e.target.closest?.('.marker');
    if (marker && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      this.cb.onTapSpot?.(marker.dataset.id);
    } else if (e.key === '+') this.zoomStep(1.5);
    else if (e.key === '-') this.zoomStep(1 / 1.5);
  }
}
