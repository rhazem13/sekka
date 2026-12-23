// Draws the scene on two canvases: the map below, the trip, train and selection above (only that one animates).
import type { LineId, Network, StationId, Trip } from '../data/types.ts';
import type { Edge, Node, Scene, Shape } from './scene.ts';
import type { Side } from './schematic.ts';

export type Lang = 'ar' | 'en';
export interface Insets { l: number; t: number; r: number; b: number }
interface Label { node: Node; side: Side; lines: string[]; w: number; h: number; bold: boolean }
interface Box { x0: number; y0: number; x1: number; y1: number }

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const SIDES: Side[] = ['e', 'w', 'se', 'ne', 'sw', 'nw', 's', 'n'];
const DIR: Record<Side, [number, number]> = { e: [1, 0], w: [-1, 0], n: [0, -1], s: [0, 1], ne: [0.8, -0.8], nw: [-0.8, -0.8], se: [0.8, 0.8], sw: [-0.8, 0.8] };

export class TransitMap {
  onTap: (id: StationId | null) => void = () => {};
  private under: CanvasRenderingContext2D;
  private over: CanvasRenderingContext2D;
  private tags: CanvasRenderingContext2D;
  private w = 0; private h = 0; private dpr = 1;
  /** Pixels per grid unit, and the screen position of 0,0. */
  private z = 20; private x = 0; private y = 0;
  /** 0 = diagram, 1 = real geography. Only the real map is shown. */
  private t = 1;
  private lang: Lang = 'ar';
  private building = false;
  private trip: Trip | null = null; private tripStart = 0; private tripIds = new Set<StationId>(); private ends = new Set<StationId>();
  private picked: StationId | null = null;
  private focus: LineId | null = null;
  private me: readonly [number, number] | null = null;
  private pad: Insets = { l: 0, t: 0, r: 0, b: 0 };
  private css: Record<string, string> = {};
  private labels: Label[] = []; private labelKey = ''; private labelAlpha = 1; private labelTime = 0; private labelTimer = 0;
  private opened = calm.matches ? 1 : 0; private born = 0;
  private dirty = true; private frame = 0; private flight = 0; private morph = 0;

  private root: HTMLElement; private net: Network; private scene: Scene;
  constructor(root: HTMLElement, net: Network, scene: Scene) {
    this.root = root; this.net = net; this.scene = scene;
    const make = () => { const c = document.createElement('canvas'); root.append(c); return c; };
    const under = make(), over = make(), b = make();
    b.tabIndex = 0;
    b.setAttribute('role', 'img');
    this.under = under.getContext('2d', { alpha: false })!;
    this.over = over.getContext('2d')!;
    this.tags = b.getContext('2d')!;
    new ResizeObserver(() => this.resize()).observe(root);
    this.resize();
    this.restyle();
    this.listen(b);
    document.addEventListener('visibilitychange', () => this.draw());
  }

  // ---- what the app sets ----

  restyle() {
    const s = getComputedStyle(document.documentElement);
    for (const k of ['desert', 'lattice', 'city', 'water', 'water-ink', 'road', 'ink', 'halo', 'star', 'faint', 'go']) this.css[k] = s.getPropertyValue(`--${k}`).trim();
    for (const id of Object.keys(this.net.lines)) this.css[id] = s.getPropertyValue(`--${id}`).trim();
    this.draw();
  }
  setLang(lang: Lang, label: string) { this.lang = lang; this.widths.clear(); this.tags.canvas.setAttribute('aria-label', label); this.labelKey = ''; this.draw(); }
  setBuilding(on: boolean) { this.building = on; this.labelKey = ''; this.draw(); }
  setInsets(pad: Insets) { this.pad = pad; }
  setFocus(line: LineId | null) { this.focus = line; this.labelKey = ''; this.draw(); }
  pick(id: StationId | null) { this.picked = id; this.labelKey = ''; this.draw(); }
  setMe(p: readonly [number, number] | null) { this.me = p; this.draw(); }
  setTrip(trip: Trip | null) {
    this.trip = trip;
    this.tripIds = new Set(trip?.legs.flatMap((l) => (l.kind === 'ride' ? l.stops : [l.from, l.to])) ?? []);
    const first = trip?.legs[0], last = trip?.legs[trip.legs.length - 1];
    this.ends = new Set(first && last ? [first.kind === 'ride' ? first.stops[0] : first.from, last.kind === 'ride' ? last.stops[last.stops.length - 1] : last.to] : []);
    this.tripStart = performance.now();
    this.labelKey = '';
    this.draw();
  }
  get layout() { return this.t > 0.5 ? 'geo' : 'diagram'; }
  setLayout(layout: 'geo' | 'diagram', animate = true, then?: () => void) {
    const from = this.t, to = layout === 'geo' ? 1 : 0;
    cancelAnimationFrame(this.morph);
    if (!animate || calm.matches || from === to) { this.t = to; this.labelAlpha = 1; this.labelKey = ''; this.draw(); then?.(); return; }
    const start = performance.now(), ms = 1500;
    const step = (now: number) => {
      const k = clamp((now - start) / ms, 0, 1);
      this.t = k === 1 ? to : from + (to - from) * k;
      this.labelAlpha = k < 0.15 ? 1 - k / 0.15 : k > 0.85 ? (k - 0.85) / 0.15 : 0;
      this.draw();
      if (k < 1) this.morph = requestAnimationFrame(step);
    };
    this.morph = requestAnimationFrame(step);
    then?.();
  }

  // ---- camera ----

  /** Moves so that these stations (or the whole network) fill the free area. */
  fit(ids: Iterable<StationId> | null, { animate = true, maxZoom = 46, minZoom = 0 } = {}) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const to = this.morphTarget();
    for (const n of ids ? [...ids].map((id) => this.scene.nodes.get(id)!) : this.scene.nodes.values()) {
      if (!ids && !this.shown(n)) continue;
      const [x, y] = to ? n.g : n.s;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
    const { l, t, r, b } = this.pad, w = Math.max(60, this.w - l - r), h = Math.max(60, this.h - t - b), m = Math.min(56, h * 0.16), mx = Math.min(96, w * 0.15);
    const z = clamp(Math.min((w - 2 * mx) / Math.max(1, x1 - x0), (h - 2 * m) / Math.max(1, y1 - y0)), Math.max(this.minZoom(), minZoom), maxZoom);
    this.fly(z, l + w / 2 - ((x0 + x1) / 2) * z, t + h / 2 - ((y0 + y1) / 2) * z, animate);
  }
  zoomBy(f: number) {
    const { l, t, r, b } = this.pad, cx = l + (this.w - l - r) / 2, cy = t + (this.h - t - b) / 2, z = clamp(this.z * f, this.minZoom(), 150), k = z / this.z;
    this.fly(z, cx - (cx - this.x) * k, cy - (cy - this.y) * k, true, 260);
  }
  private target = 1;
  private morphTarget() { return this.target; }
  /** Call before `fit` when the layout is about to change, so the camera aims at the new positions. */
  aim(layout: 'geo' | 'diagram') { this.target = layout === 'geo' ? 1 : 0; }
  /** The farthest view: the whole network with a little room around it, never a speck in an empty desert. A phone stops sooner and drags. */
  private minZoom() {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const n of this.scene.nodes.values()) { if (n.building && !this.building) continue; const [x, y] = n.g; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const { l, t, r, b } = this.pad, w = Math.max(60, this.w - l - r), h = Math.max(60, this.h - t - b);
    return Math.max(8, Math.min((w - 2 * Math.min(96, w * 0.15)) / (x1 - x0), (h - 2 * Math.min(56, h * 0.16)) / (y1 - y0)));
  }
  private fly(z: number, x: number, y: number, animate: boolean, ms = 900) {
    cancelAnimationFrame(this.flight);
    if (!animate || calm.matches) { this.z = z; this.x = x; this.y = y; this.draw(); return; }
    const a = { z: this.z, x: this.x, y: this.y }, start = performance.now(), cx = this.w / 2, cy = this.h / 2;
    // Blend zoom by ratio and the world point under the screen centre linearly.
    const wa = [(cx - a.x) / a.z, (cy - a.y) / a.z], wb = [(cx - x) / z, (cy - y) / z];
    const step = (now: number) => {
      const k = ease(clamp((now - start) / ms, 0, 1));
      this.z = a.z * (z / a.z) ** k;
      this.x = cx - (wa[0] + (wb[0] - wa[0]) * k) * this.z;
      this.y = cy - (wa[1] + (wb[1] - wa[1]) * k) * this.z;
      this.draw();
      if (k < 1) this.flight = requestAnimationFrame(step);
      else { this.labelKey = ''; this.draw(); }
    };
    this.flight = requestAnimationFrame(step);
  }
  private zoomAt(px: number, py: number, f: number) {
    const z = clamp(this.z * f, this.minZoom(), 150), k = z / this.z;
    this.x = px - (px - this.x) * k; this.y = py - (py - this.y) * k; this.z = z;
    this.draw();
  }
  private pan(dx: number, dy: number) {
    // Keep some of the network on screen.
    this.x = clamp(this.x + dx, -40 * this.z + 60, this.w + 24 * this.z - 60);
    this.y = clamp(this.y + dy, -26 * this.z + 60, this.h + 20 * this.z - 60);
    this.draw();
  }

  private listen(el: HTMLCanvasElement) {
    const live = new Map<number, [number, number]>();
    let moved = 0, vx = 0, vy = 0, last = 0, gap = 0, tap = 0;
    const pos = (e: PointerEvent | WheelEvent): [number, number] => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      cancelAnimationFrame(this.flight);
      live.set(e.pointerId, pos(e));
      if (live.size === 1) { moved = 0; vx = vy = 0; }
      if (live.size === 2) { const [a, b] = [...live.values()]; gap = Math.hypot(a[0] - b[0], a[1] - b[1]); moved = 99; }
    });
    el.addEventListener('pointermove', (e) => {
      const p = pos(e), old = live.get(e.pointerId);
      if (!old) { if (e.pointerType === 'mouse') el.style.cursor = this.hit(...p) ? 'pointer' : 'grab'; return; }
      const dx = p[0] - old[0], dy = p[1] - old[1];
      live.set(e.pointerId, p);
      if (live.size === 1) {
        moved += Math.hypot(dx, dy);
        if (moved < 5) return;
        const dt = Math.max(8, e.timeStamp - last);
        last = e.timeStamp;
        vx = vx * 0.6 + (dx / dt) * 0.4; vy = vy * 0.6 + (dy / dt) * 0.4;
        this.pan(dx, dy);
      } else if (live.size === 2) {
        const [a, b] = [...live.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        this.pan(dx / 2, dy / 2);
        if (gap) this.zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d / gap);
        gap = d;
      }
    });
    const up = (e: PointerEvent) => {
      const p = live.get(e.pointerId);
      if (!live.delete(e.pointerId) || !p || live.size) return;
      if (e.type === 'pointerup' && moved < 5) {
        const id = this.hit(...p);
        if (!id && e.timeStamp - tap < 320) { this.x += 0; this.flyAt(p, 1.8); tap = 0; return; }
        tap = id ? 0 : e.timeStamp;
        this.onTap(id);
      } else if (moved < 99 && e.timeStamp - last < 60 && !calm.matches) {
        let then = performance.now();
        const glide = (now: number) => {
          const dt = Math.min(40, now - then);
          then = now;
          this.pan(vx * dt, vy * dt);
          vx *= 0.94; vy *= 0.94;
          if (Math.hypot(vx, vy) > 0.02) this.flight = requestAnimationFrame(glide);
        };
        this.flight = requestAnimationFrame(glide);
      }
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => { e.preventDefault(); cancelAnimationFrame(this.flight); this.zoomAt(...pos(e), Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016) * (e.deltaMode ? 24 : 1))); }, { passive: false });
    el.addEventListener('keydown', (e) => {
      const step: Record<string, [number, number]> = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] };
      if (step[e.key]) this.pan(...step[e.key]);
      else if (e.key === '+' || e.key === '=') this.zoomBy(1.4);
      else if (e.key === '-') this.zoomBy(1 / 1.4);
      else return;
      e.preventDefault();
    });
  }
  private flyAt([px, py]: [number, number], f: number) { const z = clamp(this.z * f, this.minZoom(), 150), k = z / this.z; this.fly(z, px - (px - this.x) * k, py - (py - this.y) * k, true, 300); }
  private hit(px: number, py: number): StationId | null {
    let best: StationId | null = null, d = 24;
    for (const n of this.scene.nodes.values()) {
      if (!this.shown(n)) continue;
      const [x, y] = this.screen(n), e = Math.hypot(x - px, y - py) - (n.hub ? 6 : 0);
      if (e < d) { d = e; best = n.id; }
    }
    if (best) return best;
    for (const l of this.labels) { const b = this.box(l); if (px > b.x0 && px < b.x1 && py > b.y0 && py < b.y1) return l.node.id; }
    return null;
  }

  // ---- drawing ----

  private resize() {
    const r = this.root.getBoundingClientRect(), old = { w: this.w, h: this.h };
    this.w = r.width; this.h = r.height; this.dpr = Math.min(2, devicePixelRatio || 1);
    for (const { canvas: c } of [this.under, this.over, this.tags]) { c.width = this.w * this.dpr; c.height = this.h * this.dpr; }
    if (old.w) { this.x += (this.w - old.w) / 2; this.y += (this.h - old.h) / 2; }
    this.draw();
  }
  private draw() {
    this.dirty = true;
    if (!this.frame) this.frame = requestAnimationFrame((now) => this.tick(now));
  }
  private tick(now: number) {
    this.frame = 0;
    if (document.hidden) return;
    if (this.opened < 1) {
      this.born ||= now;
      this.opened = clamp((now - this.born) / 1100, 0, 1);
      this.labelAlpha = clamp((this.opened - 0.7) / 0.3, 0, 1);
      this.dirty = true;
      if (this.opened < 1) this.frame = requestAnimationFrame((n) => this.tick(n));
    }
    if (this.dirty) { this.dirty = false; this.drawMap(); }
    this.drawTrip(now);
    if ((this.trip && !calm.matches) || this.picked) this.frame ||= requestAnimationFrame((n) => this.tick(n));
  }
  /** The blend travels outward from the centre, so the city opens up instead of jumping. */
  private blend(x: number, y: number) {
    if (this.t === 0 || this.t === 1) return this.t;
    const lag = Math.min(1, Math.hypot(x, y) / 40) * 0.35;
    return ease(clamp((this.t * 1.35 - lag) / 1, 0, 1));
  }
  private shown(n: Node) { return n.lines.size > 0 && !n.building || this.building || n.building && n.lines.size > 0; }
  private screen(n: { s: readonly [number, number]; g: readonly [number, number] }): [number, number] {
    const k = this.blend(n.s[0], n.s[1]);
    return [(n.s[0] + (n.g[0] - n.s[0]) * k) * this.z + this.x, (n.s[1] + (n.g[1] - n.s[1]) * k) * this.z + this.y];
  }
  private trace(c: CanvasRenderingContext2D, { s, g }: Shape, start: boolean, reverse = false) {
    const n = s.length / 2;
    for (let j = 0; j < n; j++) {
      const i = (reverse ? n - 1 - j : j) * 2, k = this.blend(s[i], s[i + 1]);
      const x = (s[i] + (g[i] - s[i]) * k) * this.z + this.x, y = (s[i + 1] + (g[i + 1] - s[i + 1]) * k) * this.z + this.y;
      if (!j && start) c.moveTo(x, y); else c.lineTo(x, y);
    }
  }
  private width(line: LineId) { return clamp(this.z ** 0.8 * (this.net.lines[line].system === 'metro' ? 0.58 : 0.44), 2.4, 14); }

  private drawMap() {
    const c = this.under, { css } = this;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.fillStyle = css.desert; c.fillRect(0, 0, this.w, this.h);
    this.drawLattice(c);
    c.lineJoin = c.lineCap = 'round';
    const fill = (s: Shape, color: string) => { c.beginPath(); this.trace(c, s, true); c.closePath(); c.fillStyle = color; c.fill(); };
    fill(this.scene.ring, css.city);
    c.strokeStyle = css.road; c.lineWidth = clamp(this.z * 0.09, 1, 5); c.stroke();
    fill(this.scene.water, css.water);
    for (const s of this.scene.islands) fill(s, css.city);
    this.drawWaterName(c);
    this.drawLandmarks(c);

    const dim = !!this.trip || !!this.focus;
    c.save();
    if (this.opened < 1) { // first view: the network opens from the centre through one big star
      const o = this.screen(this.scene.nodes.get('shohadaa')!), k = this.opened, r = k * k * (3 - 2 * k) * Math.hypot(this.w, this.h) * 1.25;
      c.beginPath();
      for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8 + (1 - k) * 0.8, q = i % 2 ? r * 0.7654 : r; c.lineTo(o[0] + Math.cos(a) * q, o[1] + Math.sin(a) * q); }
      c.clip();
    }
    for (const pass of ['case', 'line'] as const) {
      for (const chain of this.scene.chains) {
        if (chain.building && !this.building) continue;
        const faint = dim && (this.trip !== null || this.focus !== chain.line), w = this.width(chain.line);
        c.beginPath();
        chain.edges.forEach((e, i) => this.trace(c, e, !i || chain.edges[i - 1].b !== e.a));
        c.setLineDash(chain.building && pass === 'line' ? [w * 0.9, w * 1.5] : []);
        c.lineCap = chain.building ? 'butt' : 'round';
        if (pass === 'case') { c.strokeStyle = css.halo; c.globalAlpha = 0.55; c.lineWidth = w + clamp(this.z * 0.12, 2, 5); c.stroke(); c.globalAlpha = 1; continue; }
        c.strokeStyle = faint ? this.mix(css[chain.line], css.faint, 0.74) : css[chain.line];
        c.lineWidth = chain.building ? w * 0.7 : w;
        c.stroke();
        // Buses run on the road, not on rails: the BRT line is hollow.
        if (chain.line === 'brt' && w > 4 && !chain.building) { c.strokeStyle = css.halo; c.lineWidth = w * 0.3; c.stroke(); }
      }
    }
    c.setLineDash([]);
    this.drawWalks(c);
    for (const n of this.scene.nodes.values()) if (this.shown(n) && !this.tripIds.has(n.id)) this.drawStation(c, n, dim && !this.tripIds.has(n.id) && !(this.focus && n.lines.has(this.focus)));
    c.restore();
    this.drawLabels(this.tags, dim);
  }
  /** Star-and-cross tiling in the desert around the diagram; it dissolves when the real map takes over. */
  private tile: { key: string; canvas: HTMLCanvasElement } | null = null;
  private drawLattice(c: CanvasRenderingContext2D) {
    const alpha = (1 - this.blend(12, 0)) * clamp((this.z - 7) / 6, 0, 1);
    if (alpha <= 0) return;
    const color = this.css.lattice, size = 192, unit = 3;
    if (this.tile?.key !== color) {
      const canvas = document.createElement('canvas'), t = canvas.getContext('2d')!;
      canvas.width = canvas.height = size;
      for (const x of [0, size]) for (const y of [0, size]) star(t, x, y, size / 2, null, color, 5);
      this.tile = { key: color, canvas };
    }
    const p = c.createPattern(this.tile.canvas, 'repeat')!, k = (this.z * unit) / size;
    p.setTransform(new DOMMatrix([k, 0, 0, k, this.x, this.y]));
    c.globalAlpha = alpha; c.fillStyle = p; c.fillRect(0, 0, this.w, this.h); c.globalAlpha = 1;
  }
  private mixed = new Map<string, string>();
  private mix(a: string, b: string, k: number) {
    const key = a + b + k;
    if (!this.mixed.has(key)) {
      const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), [p, q] = [rgb(a), rgb(b)];
      this.mixed.set(key, `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * k)).join()})`);
    }
    return this.mixed.get(key)!;
  }
  private drawWalks(c: CanvasRenderingContext2D) {
    c.lineCap = 'round';
    for (const w of this.net.walks) {
      const a = this.scene.nodes.get(w.a)!, b = this.scene.nodes.get(w.b)!;
      if (!this.shown(a) || !this.shown(b) || ((a.building || b.building) && !this.building)) continue;
      const p = this.screen(a), q = this.screen(b);
      c.beginPath(); c.moveTo(...p); c.lineTo(...q);
      c.strokeStyle = this.css.ink; c.lineWidth = clamp(this.z * 0.16, 3, 7); c.stroke();
      c.strokeStyle = this.css.halo; c.lineWidth = clamp(this.z * 0.08, 1.2, 3.5); c.stroke();
    }
  }
  private hub(n: Node) { return n.hub || (this.building && n.soon); }
  private radius(n: Node) {
    if (this.ends.has(n.id)) return clamp(this.z * 0.42, 8, 16);
    return this.hub(n) ? clamp(this.z * (this.layout === 'geo' ? 0.28 : 0.36), 4.5, 14) : n.end ? clamp(this.z * 0.24, 3, 9) : clamp(this.z * 0.13, 0, 5);
  }
  private drawStation(c: CanvasRenderingContext2D, n: Node, dim: boolean) {
    const [x, y] = this.screen(n), r = this.radius(n), { css } = this;
    if (x < -20 || y < -20 || x > this.w + 20 || y > this.h + 20) return;
    if (this.hub(n)) return star(c, x, y, r, css.star, dim ? this.mix(css.ink, css.faint, 0.55) : css.ink, clamp(this.z * 0.06, 1.3, 2.6));
    const line = [...n.lines][0];
    if (n.building || !line) {
      if (this.z < 12) return;
      c.beginPath(); c.arc(x, y, Math.max(2.4, r), 0, 7); c.fillStyle = css.halo; c.fill();
      c.strokeStyle = css.ink; c.globalAlpha = 0.5; c.lineWidth = 1; c.stroke(); c.globalAlpha = 1;
      return;
    }
    if (n.end) {
      c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = css.star; c.fill();
      c.strokeStyle = dim ? this.mix(css[line], css.faint, 0.6) : css[line]; c.lineWidth = r * 0.62; c.stroke();
    } else if (r > 1.2) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = css.star; c.fill(); }
  }
  private drawWaterName(c: CanvasRenderingContext2D) {
    const { s, g } = this.scene.river, k = this.blend(s[0], s[1]), size = clamp(this.z * (this.layout === 'geo' ? 0.6 : 1.15), 0, 60) & ~1;
    if (size < 11) return;
    c.save();
    c.translate((s[0] + (g[0] - s[0]) * k) * this.z + this.x, (s[1] + (g[1] - s[1]) * k) * this.z + this.y);
    c.rotate(s[2] + (g[2] - s[2]) * k);
    c.font = this.lang === 'ar' ? `400 ${size * 1.25}px Qahiri` : `600 ${size * 0.8}px ${FONT}`;
    c.fillStyle = this.css['water-ink']; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(this.lang === 'ar' ? 'النيل' : 'Nile', 0, 0);
    c.restore();
  }
  private drawLandmarks(c: CanvasRenderingContext2D) {
    if (this.z < 11) return;
    const size = Math.round(clamp(9 + this.z * 0.05, 10, 13));
    c.fillStyle = c.strokeStyle = this.css.road;
    c.font = `500 ${size}px ${FONT}`;
    c.textAlign = 'center'; c.textBaseline = 'top';
    for (const l of this.scene.landmarks) { const [x, y] = this.screen(l); glyph(c, l.id, x, y, clamp(this.z * 0.45, 9, 17)); if (this.z > (l.id === 'tower' ? 44 : 24)) c.fillText(l[this.lang], x, y + clamp(this.z * 0.45, 9, 17) * 0.75); }
  }

  // ---- labels ----

  private placeLabels() {
    const zq = Math.round(Math.log(this.z) * 14), key = [zq, this.t, this.lang, this.building, this.picked, this.focus, this.tripIds.size, this.tripStart].join();
    if (key === this.labelKey) return;
    // While zooming, choosing labels a few times a second is enough; positions still follow every frame.
    const now = performance.now(), fresh = this.labelKey === '';
    if (!fresh && now - this.labelTime < 180) { clearTimeout(this.labelTimer); this.labelTimer = window.setTimeout(() => this.draw(), 190); return; }
    this.labelTime = now;
    this.labelKey = key;
    const c = this.tags, z = this.z, geo = this.t > 0.5, placed: Box[] = [], discs: Box[] = [], out: Label[] = [];
    // Work in screen pixels with the current offset; the result only depends on zoom.
    const nodes = [...this.scene.nodes.values()].filter((n) => this.shown(n));
    for (const n of nodes) { const [x, y] = this.screen(n), r = Math.max(2, this.radius(n)); discs.push({ x0: x - r, y0: y - r, x1: x + r, y1: y + r }); }
    const cells = new Set<number>(), cell = 7, at = (x: number, y: number) => Math.floor(x / cell) * 65536 + Math.floor(y / cell);
    for (const ch of this.scene.chains) {
      if (ch.building && !this.building) continue;
      for (const { s, g } of ch.edges) for (let i = 2; i < s.length; i += 2) {
        const f = geo ? g : s, x0 = f[i - 2] * z + this.x, y0 = f[i - 1] * z + this.y, x1 = f[i] * z + this.x, y1 = f[i + 1] * z + this.y, m = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / cell);
        for (let j = 0; j <= m; j++) cells.add(at(x0 + ((x1 - x0) * j) / m, y0 + ((y1 - y0) * j) / m));
      }
    }
    const rank = (n: Node) => (n.id === this.picked ? 0 : this.tripIds.has(n.id) ? (this.ends.has(n.id) ? 1 : 2) : this.focus && n.lines.has(this.focus) ? 3 : this.hub(n) ? 4 : n.end ? 5 : n.building || !n.lines.size ? 7 : 6);
    nodes.map((n) => [rank(n), n] as const).sort((a, b) => a[0] - b[0]).forEach(([rk, node]) => {
      if (rk === 6 && z < 21 || rk === 7 && z < 24 || rk === 5 && z < 12 || rk === 4 && z < 9.5) return;
      if (rk > 1 && this.twin(node)) return;
      const bold = rk <= 1 || rk === 4 || rk === 5;
      const i = nodes.indexOf(node), order = geo ? [node.side, ...SIDES.filter((s) => s !== node.side)] : rk <= 3 ? [node.side, ...SIDES.filter((s) => s !== node.side)] : [node.side];
      // Tried in order: names of a trip must stay in the free part of the screen, then clear of lines, then of stations.
      const rules = rk <= 1 ? [7, 6, 4, 0] : rk === 2 ? [7, 6] : geo && rk > 5 ? [3] : [3, 2];
      for (const rule of rules) {
        for (const side of order) {
          const label = this.measure(c, node, side, bold), b = this.box(label);
          if (rule & 4 && (b.x0 < this.pad.l + 5 || b.x1 > this.w - this.pad.r - 5)) continue;
          const over = (o: Box) => o.x0 < b.x1 && o.x1 > b.x0 && o.y0 < b.y1 && o.y1 > b.y0;
          if (placed.some(over) || rule & 2 && discs.some((d, j) => j !== i && over(d))) continue;
          if (rule & 1) {
            let crossed = false;
            for (let x = b.x0 + 3; x <= b.x1 - 2 && !crossed; x += cell) for (let y = b.y0 + 4; y <= b.y1 - 3; y += cell - 1) if (cells.has(at(x, y))) { crossed = true; break; }
            if (crossed) continue;
          }
          placed.push({ x0: b.x0 - 7, y0: b.y0 - 1, x1: b.x1 + 7, y1: b.y1 + 1 });
          out.push(label);
          return;
        }
      }
    });
    this.labels = out;
  }
  /** Two linked stations with one name get one label. */
  private twin(n: Node) { const s = this.net.stations; return this.net.walks.some((w) => w.b === n.id && s[w.a][this.lang] === s[w.b][this.lang] && this.shown(this.scene.nodes.get(w.a)!)); }
  /** Whole half pixels: every new font size costs the browser a round of glyph drawing. */
  private size(bold: boolean) { return Math.round((clamp(9.5 + this.z * 0.1, 11.5, 17) + (bold ? 1.5 : 0)) * 2) / 2; }
  private widths = new Map<string, number>();
  private measure(c: CanvasRenderingContext2D, node: Node, side: Side, bold: boolean): Label {
    const size = this.size(bold), text = this.net.stations[node.id][this.lang];
    const width = (t: string) => {
      const key = `${bold}${t}`;
      if (!this.widths.has(key)) { c.font = `${bold ? 700 : 500} 100px ${FONT}`; this.widths.set(key, c.measureText(t).width / 100); }
      return this.widths.get(key)! * size;
    };
    let lines = [text], w = width(text);
    if (w > size * 6.4 && text.includes(' ')) {
      const words = text.split(' ');
      let best = w;
      for (let i = 1; i < words.length; i++) {
        const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')], m = Math.max(...pair.map(width));
        if (m < best) { best = m; lines = pair; }
      }
      w = best;
    }
    return { node, side, lines, w, h: size * 1.12 * lines.length, bold };
  }
  private box({ node, side, w, h }: Label): Box {
    const [x, y] = this.screen(node), [dx, dy] = DIR[side], r = Math.max(this.radius(node), this.width([...node.lines][0] ?? 'm4') / 2) + 4;
    const x0 = dx > 0 ? x + dx * r : dx < 0 ? x + dx * r - w : x - w / 2, y0 = dy === 0 ? y - h / 2 : dy > 0 ? y + dy * r - (dx ? h * 0.2 : 0) : y + dy * r - h + (dx ? h * 0.2 : 0);
    return { x0, y0, x1: x0 + w, y1: y0 + h };
  }
  private drawLabels(c: CanvasRenderingContext2D, dim: boolean) {
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, this.w, this.h);
    if (this.labelAlpha <= 0) return;
    if (this.t === 0 || this.t === 1) this.placeLabels();
    c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.direction = this.lang === 'ar' ? 'rtl' : 'ltr';
    for (const l of this.labels) {
      const b = this.box(l), size = this.size(l.bold), id = l.node.id, on = !dim || this.tripIds.has(id) || id === this.picked || (!!this.focus && l.node.lines.has(this.focus));
      if (b.x1 < 0 || b.y1 < 0 || b.x0 > this.w || b.y0 > this.h) continue;
      c.globalAlpha = this.labelAlpha * (on ? 1 : 0.42) * (l.node.building || !l.node.lines.size ? 0.62 : 1);
      c.font = `${l.bold ? 700 : 500} ${size}px ${FONT}`;
      c.strokeStyle = this.css.halo; c.lineWidth = 3.2; c.fillStyle = this.css.ink;
      const [dx] = DIR[l.side];
      c.textAlign = dx > 0 ? 'left' : dx < 0 ? 'right' : 'center';
      const x = dx > 0 ? b.x0 : dx < 0 ? b.x1 : (b.x0 + b.x1) / 2;
      l.lines.forEach((text, i) => { const y = b.y0 + (l.h / l.lines.length) * (i + 0.5) + size * 0.06; c.strokeText(text, x, y); c.fillText(text, x, y); });
    }
    c.globalAlpha = 1;
  }

  // ---- trip and train ----

  private edge(a: StationId, b: StationId): [Edge, boolean] { const e = this.scene.edges.get(`${a}|${b}`); return e ? [e, false] : [this.scene.edges.get(`${b}|${a}`)!, true]; }
  private drawTrip(now: number) {
    const c = this.over, { css } = this;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, this.w, this.h);
    c.lineJoin = c.lineCap = 'round';
    if (this.trip) {
      // One hop at a time: length in time units, so the line lights up and the train runs station by station.
      const hops: { line: LineId | null; a: StationId; b: StationId; stop: boolean }[] = [];
      for (const leg of this.trip.legs) {
        if (leg.kind === 'walk') hops.push({ line: null, a: leg.from, b: leg.to, stop: true });
        else for (let i = 1; i < leg.path.length; i++) hops.push({ line: leg.line, a: leg.path[i - 1], b: leg.path[i], stop: leg.stops.includes(leg.path[i]) });
      }
      const reveal = calm.matches ? hops.length : Math.min(hops.length, ((now - this.tripStart) / 1100) * hops.length), pulse = this.width('m1');
      const points = (h: (typeof hops)[number]) => {
        if (!h.line) return [this.screen(this.scene.nodes.get(h.a)!), this.screen(this.scene.nodes.get(h.b)!)];
        const [e, rev] = this.edge(h.a, h.b), out: [number, number][] = [], n = e.s.length / 2;
        for (let j = 0; j < n; j++) { const i = (rev ? n - 1 - j : j) * 2, k = this.blend(e.s[i], e.s[i + 1]); out.push([(e.s[i] + (e.g[i] - e.s[i]) * k) * this.z + this.x, (e.s[i + 1] + (e.g[i + 1] - e.s[i + 1]) * k) * this.z + this.y]); }
        return out;
      };
      const part = (pts: [number, number][], k: number) => {
        let total = 0;
        for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        let left = total * k;
        const out = [pts[0]];
        let angle = 0;
        for (let i = 1; i < pts.length; i++) {
          const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) || 1e-6;
          angle = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]);
          if (d >= left) { out.push([pts[i - 1][0] + ((pts[i][0] - pts[i - 1][0]) * left) / d, pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * left) / d]); break; }
          out.push(pts[i]); left -= d;
        }
        return { out, angle };
      };
      const lit = hops.slice(0, Math.ceil(reveal)).map((h, i) => ({ h, pts: i + 1 > reveal ? part(points(h), reveal - i).out : points(h) }));
      for (const pass of [0, 1]) {
        let i = 0;
        while (i < lit.length) {
          const line = lit[i].h.line;
          c.beginPath(); c.moveTo(...lit[i].pts[0]);
          for (; i < lit.length && lit[i].h.line === line; i++) for (const p of lit[i].pts) c.lineTo(...p);
          if (line) { c.strokeStyle = pass ? css[line] : css.halo; c.lineWidth = pulse * 1.25 + (pass ? 0 : 5); c.stroke(); }
          else { c.strokeStyle = pass ? css.ink : css.halo; c.lineWidth = pass ? 3 : 7; c.setLineDash(pass ? [1, 6] : []); c.stroke(); c.setLineDash([]); }
        }
      }
      const seen = new Set<StationId>();
      for (const { h } of lit) for (const id of [h.a, h.b]) {
        if (seen.has(id) || !this.tripIds.has(id)) continue;
        seen.add(id);
        const n = this.scene.nodes.get(id)!, [x, y] = this.screen(n);
        if (this.ends.has(id)) star(c, x, y, this.radius(n), css.go, css.ink, 2.4);
        else if (this.changesAt(id)) star(c, x, y, clamp(this.z * 0.36, 6.5, 14), css.star, css.ink, 2.2);
        else { c.beginPath(); c.arc(x, y, clamp(this.z * 0.14, 1.6, 5), 0, 7); c.fillStyle = css.star; c.fill(); }
      }
      if (!calm.matches && reveal >= hops.length) this.drawTrain(c, now, hops, points, part);
    }
    if (this.me) {
      const [x, y] = [this.me[0] * this.z + this.x, this.me[1] * this.z + this.y];
      if (this.t === 1) { c.beginPath(); c.arc(x, y, 7, 0, 7); c.fillStyle = css.m2; c.fill(); c.strokeStyle = css.star; c.lineWidth = 3; c.stroke(); }
    }
    if (this.picked) {
      const n = this.scene.nodes.get(this.picked)!, [x, y] = this.screen(n), k = calm.matches ? 0.4 : (now % 1700) / 1700, r = Math.max(9, this.radius(n) + 5);
      c.globalAlpha = 1 - k; star(c, x, y, r + k * 16, null, css.ink, 2); c.globalAlpha = 1;
      star(c, x, y, r, css.go, css.ink, 2.2);
    }
  }
  private changesAt(id: StationId) { return this.trip!.legs.some((l, i) => i > 0 && (l.kind === 'ride' ? l.stops[0] : l.from) === id); }
  private drawTrain(c: CanvasRenderingContext2D, now: number, hops: { line: LineId | null; a: StationId; b: StationId; stop: boolean }[], points: (h: (typeof hops)[number]) => [number, number][], part: (p: [number, number][], k: number) => { out: [number, number][]; angle: number }) {
    const go = clamp(9000 / hops.length, 340, 700), dwell = 150, loop = hops.length * (go + dwell) + 1400;
    const t = (now - this.tripStart - 1100) % loop, i = Math.min(hops.length - 1, Math.floor(t / (go + dwell))), k = ease(clamp((t - i * (go + dwell)) / go, 0, 1));
    const h = hops[i], w = this.width('m1') * 1.25, fade = Math.min(1, t / 250, (loop - t) / 500);
    if (fade <= 0) return;
    c.globalAlpha = fade;
    const run = (d: number): { x: number; y: number; a: number } => { // d = pixels behind the front of the train
      let j = i, pts = points(hops[j]), total = length(pts), pos = total * k - d;
      while (pos < 0 && j > 0 && hops[j - 1].line === h.line) { j--; pts = points(hops[j]); total = length(pts); pos += total; }
      const { out, angle } = part(pts, clamp(pos / (total || 1), 0, 1)), p = out[out.length - 1];
      return { x: p[0], y: p[1], a: angle };
    };
    if (!h.line) { const p = run(0); c.beginPath(); c.arc(p.x, p.y, 5, 0, 7); c.fillStyle = this.css.ink; c.fill(); c.strokeStyle = this.css.halo; c.lineWidth = 2; c.stroke(); }
    else {
      const car = clamp(w * 1.5, 9, 22), cars = this.net.lines[h.line].system === 'brt' ? 2 : 4;
      for (let n = cars - 1; n >= 0; n--) {
        const p = run(n * (car + 1.5) + car / 2);
        c.save(); c.translate(p.x, p.y); c.rotate(p.a);
        c.beginPath(); c.roundRect(-car / 2, -w * 0.62, car, w * 1.24, w * 0.3);
        c.fillStyle = this.css.star; c.fill(); c.strokeStyle = this.css.ink; c.lineWidth = 1.6; c.stroke();
        c.fillStyle = this.css[h.line]; c.fillRect(-car / 2 + 2.5, -w * 0.18, car - 5, w * 0.36);
        c.restore();
      }
    }
    c.globalAlpha = 1;
  }
}

const length = (pts: [number, number][]) => pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
export const FONT = "'Signika Variable', 'Mada Variable', sans-serif";

/** The eight-pointed star of Mamluk woodwork: two squares, one turned by 45°. */
export function star(c: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string | null, ink: string, line: number) {
  c.beginPath();
  for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8, q = i % 2 ? r * 0.7654 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  c.lineJoin = 'miter'; c.strokeStyle = ink; c.lineWidth = line; c.stroke(); c.lineJoin = 'round';
}

/** Small solid signs for orientation, drawn in a 2 x 2 box around x, y. */
function glyph(c: CanvasRenderingContext2D, id: string, x: number, y: number, r: number) {
  const p = (...pts: number[]) => { c.beginPath(); for (let i = 0; i < pts.length; i += 2) c.lineTo(x + pts[i] * r, y + pts[i + 1] * r); c.closePath(); c.fill(); };
  if (id === 'pyramids') { p(-1.2, 0.6, -0.35, -0.7, 0.5, 0.6); p(0.3, 0.1, 0.62, -0.3, 1.25, 0.6, 0.63, 0.6); }
  else if (id === 'tower') p(-0.14, 0.6, -0.1, -0.7, -0.22, -0.85, -0.16, -1.1, -0.04, -1.15, 0, -1.6, 0.04, -1.15, 0.16, -1.1, 0.22, -0.85, 0.1, -0.7, 0.14, 0.6);
  else if (id === 'citadel') { c.beginPath(); c.arc(x, y, r * 0.42, Math.PI, 0); c.fill(); c.fillRect(x - r * 0.7, y, r * 1.4, r * 0.6); p(-0.72, 0, -0.6, -1.2, -0.48, 0); p(0.48, 0, 0.6, -1.2, 0.72, 0); }
  else if (id === 'azhar') { c.beginPath(); c.arc(x + r * 0.2, y, r * 0.36, Math.PI, 0); c.fill(); c.fillRect(x - r * 0.6, y, r * 1.2, r * 0.6); p(-0.6, 0, -0.55, -0.8, -0.4, -1.1, -0.25, -0.8, -0.2, 0); }
  else if (id === 'airport') p(0, -0.9, 0.13, -0.5, 0.13, -0.2, 0.9, 0.3, 0.9, 0.48, 0.13, 0.25, 0.1, 0.65, 0.32, 0.85, 0.32, 0.98, 0, 0.88, -0.32, 0.98, -0.32, 0.85, -0.1, 0.65, -0.13, 0.25, -0.9, 0.48, -0.9, 0.3, -0.13, -0.2, -0.13, -0.5);
  else if (id === 'gem') p(-1, 0.6, -1, -0.1, 0.9, -0.6, 0.9, 0.6);
  else if (id === 'iconic') p(-0.2, 0.6, -0.28, -0.9, 0, -1.5, 0.28, -0.9, 0.2, 0.6);
  else if (id === 'mokattam') p(-1.3, 0.6, -0.8, -0.1, -0.3, -0.35, 0.2, -0.3, 0.6, -0.55, 1.3, 0.6);
}
