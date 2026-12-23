// Turns the data into two matching drawings, the diagram (s) and the real geography (g).
// Every shape has the same number of points in both, so morphing is a straight blend.
import type { Geo, LineId, Network, StationId } from '../data/types.ts';
import * as sch from './schematic.ts';

type P = readonly [number, number];
export interface Shape { s: Float32Array; g: Float32Array }
export interface Node { id: StationId; s: P; g: P; side: sch.Side; lines: Set<LineId>; building: boolean; end: boolean; hub: boolean; /** A hub once the lines being built open. */ soon: boolean }
export interface Edge extends Shape { key: string; a: StationId; b: StationId; line: LineId; building: boolean }
/** Consecutive edges drawn as one stroke. */
export interface Chain { line: LineId; building: boolean; edges: Edge[] }
export interface Scene {
  nodes: Map<StationId, Node>; edges: Map<string, Edge>; chains: Chain[];
  water: Shape; islands: Shape[]; ring: Shape;
  /** Where the river's name goes: x, y, angle. */
  river: { s: number[]; g: number[] };
  landmarks: { id: string; ar: string; en: string; s: P; g: P }[];
}

/** One grid unit is 1.3 km on the real map; Al Shohadaa sits at 0,0 in both. */
const KM = 1.3, LAT = 111.32 / KM, LON = LAT * Math.cos(30.06 * Math.PI / 180);
export function projector(geo: Geo) {
  const [lon0, lat0] = geo.stations.shohadaa;
  return ([lon, lat]: readonly [number, number]): P => [(lon - lon0) * LON, (lat0 - lat) * LAT];
}

const flip = <T,>(a: T[] | undefined) => a && [...a].reverse();
const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function lengths(line: P[]) {
  const out = [0];
  for (let i = 1; i < line.length; i++) out.push(out[i - 1] + dist(line[i - 1], line[i]));
  return out;
}
function at(line: P[], len: number[], d: number): P {
  let i = 1;
  while (i < line.length - 1 && len[i] < d) i++;
  const span = len[i] - len[i - 1] || 1, k = Math.min(1, Math.max(0, (d - len[i - 1]) / span));
  return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * k, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * k];
}
function slice(line: P[], len: number[], from: number, to: number): P[] {
  return [at(line, len, from), ...line.filter((_, i) => len[i] > from + 1e-6 && len[i] < to - 1e-6), at(line, len, to)];
}
/** Rounds the inner corners of a polyline. */
function fillet(line: P[], r: number): P[] {
  const out: P[] = [line[0]];
  for (let i = 1; i < line.length - 1; i++) {
    const [a, b, c] = [line[i - 1], line[i], line[i + 1]], k = Math.min(r, dist(a, b) / 2, dist(b, c) / 2);
    const p = at([b, a], [0, dist(a, b)], k), q = at([b, c], [0, dist(b, c)], k);
    for (let j = 0; j <= 5; j++) {
      const t = j / 5, u = 1 - t;
      out.push([u * u * p[0] + 2 * u * t * b[0] + t * t * q[0], u * u * p[1] + 2 * u * t * b[1] + t * t * q[1]]);
    }
  }
  out.push(line[line.length - 1]);
  return out;
}
/** Same points along both lines: the union of both sets of vertices, by share of length. */
function match(s: P[], g: P[]): Shape {
  const ls = lengths(s), lg = lengths(g), S = ls[ls.length - 1] || 1, G = lg[lg.length - 1] || 1;
  const ks = [...new Set([...ls.map((l) => l / S), ...lg.map((l) => l / G)].map((k) => Math.round(k * 1e4) / 1e4))].sort((a, b) => a - b);
  return { s: new Float32Array(ks.flatMap((k) => [...at(s, ls, k * S)])), g: new Float32Array(ks.flatMap((k) => [...at(g, lg, k * G)])) };
}
/** Closed rings: blend stretch by stretch between matching corner points. */
function matchRing(s: P[], g: P[], pins: readonly (readonly [P, P])[]): Shape {
  const cut = (ring: P[], at: P[]) => {
    const near = (p: P) => ring.reduce((best, q, i) => (dist(p, q) < dist(p, ring[best]) ? i : best), 0);
    let idx = at.map(near);
    const forward = idx.filter((v, i) => (idx[(i + 1) % idx.length] - v + ring.length) % ring.length < ring.length / 2).length > idx.length / 2;
    if (!forward) { ring = [...ring].reverse(); idx = idx.map((i) => ring.length - 1 - i); }
    return idx.map((from, i) => {
      const to = idx[(i + 1) % idx.length], out: P[] = [ring[from]];
      for (let j = from; j !== to || out.length === 1; ) { j = (j + 1) % ring.length; out.push(ring[j]); if (out.length > ring.length + 1) break; }
      return out;
    });
  };
  const cs = cut(s, pins.map((p) => p[0])), cg = cut(g, pins.map((p) => p[1]));
  const parts = cs.map((c, i) => match(c, cg[i]));
  const join = (k: 's' | 'g') => { const out: number[] = []; for (const p of parts) out.push(...p[k]); return new Float32Array(out); };
  return { s: join('s'), g: join('g') };
}
const bbox = (pts: P[]) => pts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [1e9, 1e9, -1e9, -1e9]);
const corners = (pts: P[]): P[] => { const [x0, y0, x1, y1] = bbox(pts); return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; };

/** River outline from a centre line: right bank up, left bank back. Also returns its four end corners. */
function banks(line: [number, number, number][]) {
  const left: P[] = [], right: P[] = [];
  line.forEach(([x, y, w], i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
    const d1 = i ? norm([x - a[0], y - a[1]]) : norm([b[0] - x, b[1] - y]);
    const d2 = i < line.length - 1 ? norm([b[0] - x, b[1] - y]) : d1;
    const m = norm([d1[0] + d2[0], d1[1] + d2[1]]), k = w / Math.max(0.5, m[0] * d1[0] + m[1] * d1[1]);
    right.push([x - m[1] * k, y + m[0] * k]);
    left.push([x + m[1] * k, y - m[0] * k]);
  });
  return { left, right };
}
const norm = ([x, y]: P): P => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };

export function buildScene(net: Network, geo: Geo): Scene {
  const project = projector(geo), nodes: Scene['nodes'] = new Map(), edges: Scene['edges'] = new Map(), chains: Chain[] = [];
  const side = new Map<StationId, sch.Side>(sch.sides.flatMap(([s, ids]) => ids.map((id) => [id, s] as const)));

  for (const [lineId, line] of Object.entries(net.lines) as [LineId, Network['lines'][LineId]][]) {
    const open = line.patterns.filter((p) => p.status === 'open').map((p) => p.stations);
    const running = new Set(open.flatMap((ids) => ids.slice(1).flatMap((id, i) => [`${ids[i]}|${id}`, `${id}|${ids[i]}`])));
    for (const way of sch.ways[lineId]) {
      // Which stations lie along this drawn way: the stretch of any service between its first and last pin.
      const pins = way.filter((p) => p.length === 3).map((p) => p[2]!), first = pins[0], last = pins[pins.length - 1];
      const ids = line.patterns.map((p) => p.stations).find((l) => l.includes(first) && l.includes(last));
      if (!ids) throw new Error(`schematic: no service of ${lineId} runs from ${first} to ${last}`);
      const [i0, i1] = [ids.indexOf(first), ids.indexOf(last)], used = i0 < i1 ? ids.slice(i0, i1 + 1) : ids.slice(i1, i0 + 1).reverse();
      const pts = way.map((p) => [p[0], p[1]] as P), len = lengths(pts), where = new Map<StationId, number>();
      way.forEach((p, i) => { if (p[2]) where.set(p[2], len[i]); });
      let from = 0;
      for (let i = 1; i < used.length; i++) {
        if (!where.has(used[i])) continue;
        const a = where.get(used[from])!, b = where.get(used[i])!;
        for (let j = from + 1; j < i; j++) where.set(used[j], a + ((b - a) * (j - from)) / (i - from));
        from = i;
      }
      let chain: Chain | null = null;
      used.forEach((id, i) => {
        const s = at(pts, len, where.get(id)!);
        if (!nodes.has(id)) nodes.set(id, { id, s, g: project(geo.stations[id]), side: side.get(id) ?? 'e', lines: new Set(), building: !!net.stations[id].building, end: false, hub: false, soon: false });
        else if (dist(nodes.get(id)!.s, s) > 0.01) throw new Error(`schematic: ${id} is pinned in two places`);
        if (!i) return;
        const prev = used[i - 1], key = `${prev}|${id}`, building = !running.has(key);
        const track = geo.tracks[key] ?? flip(geo.tracks[`${id}|${prev}`]) ?? [geo.stations[prev], geo.stations[id]];
        const edge: Edge = { key, a: prev, b: id, line: lineId, building, ...match(fillet(slice(pts, len, where.get(prev)!, where.get(id)!), 0.7), track.map(project)) };
        edges.set(key, edge);
        if (chain?.building !== building) chains.push((chain = { line: lineId, building, edges: [] }));
        chain.edges.push(edge);
      });
    }
    for (const ids of open) { for (const id of ids) nodes.get(id)?.lines.add(lineId); for (const id of [ids[0], ids[ids.length - 1]]) if (nodes.has(id)) nodes.get(id)!.end = true; }
    for (const p of line.patterns) p.stations.forEach((id, i) => { if (i && !edges.has(`${p.stations[i - 1]}|${id}`) && !edges.has(`${id}|${p.stations[i - 1]}`)) throw new Error(`schematic: ${p.stations[i - 1]} to ${id} is not drawn`); });
  }
  // A hub is where people change: several lines, or a line that splits.
  const next = new Map<StationId, Set<StationId>>();
  for (const e of edges.values()) if (!e.building) for (const [p, q] of [[e.a, e.b], [e.b, e.a]]) next.set(p, (next.get(p) ?? new Set()).add(q));
  for (const node of nodes.values()) node.hub = node.lines.size > 1 || (next.get(node.id)?.size ?? 0) > 2;
  for (const w of net.walks) for (const id of [w.a, w.b]) if (!nodes.get(id)!.building) nodes.get(id)!.hub = true;

  for (const ch of chains) if (ch.building) for (const e of ch.edges) for (const id of [e.a, e.b]) { const n = nodes.get(id)!; if (n.lines.size && !n.lines.has(ch.line)) n.soon = true; }

  return {
    nodes, edges, chains, ...land(geo, project, nodes),
    landmarks: geo.landmarks.map((l) => ({ id: l.id, ...l.name, s: sch.landmarks[l.id] ?? [0, 0], g: project(l.at) })),
  };
}

const thick = (ring: P[], step = 0.4) => ring.flatMap((p, i): P[] => { const q = ring[(i + 1) % ring.length], n = Math.ceil(dist(p, q) / step); return Array.from({ length: n }, (_, j) => [p[0] + ((q[0] - p[0]) * j) / n, p[1] + ((q[1] - p[1]) * j) / n]); });
/** Stations near the bank, in order up the right bank and down the left: they keep the river beside the right places while it morphs. */
const BANK = [['maadi', 'malek-saleh', 'maspero', 'mezallat'], ['imbaba', 'kit-kat', 'mounib']];

function land(geo: Geo, project: (p: readonly [number, number]) => P, nodes: Scene['nodes']): Pick<Scene, 'water' | 'islands' | 'ring' | 'river'> {
  const river = geo.nile[0].map(project), ys = river.map((p) => p[1]), north = Math.min(...ys) + 0.3, south = Math.max(...ys) - 0.3;
  // The diagram's outline: up the right bank and the Damietta branch, round the fork, up and down the Rosetta branch, down the left bank.
  const main = banks(sch.nile[0]), side = banks(sch.nile[1]), last = main.left.length - 1;
  const [fork, joint] = sch.forks, split = main.left.findIndex((p) => p[1] < joint[1]);
  const drawn = [...main.right, ...main.left.slice(split + 1).reverse().filter((p) => p[1] < fork[1]), fork, ...side.right.slice(1), ...side.left.slice(1).reverse(), joint, ...main.left.slice(0, split).reverse()];
  // The same corners on the real river, which leaves the frame twice in the north and once in the south.
  const byX = (a: P, b: P) => a[0] - b[0], top = river.filter((p) => p[1] < north).sort(byX), foot = river.filter((p) => p[1] > south).sort(byX), halfway = (top[0][0] + top[top.length - 1][0]) / 2;
  const west = top.filter((p) => p[0] < halfway), east = top.filter((p) => p[0] > halfway), cut = [river.indexOf(west[west.length - 1]), river.indexOf(east[0])].sort((a, b) => a - b);
  const realFork = river.slice(cut[0], cut[1] + 1).reduce((a, b) => (b[1] > a[1] ? b : a)), pin = (id: StationId): [P, P] => [nodes.get(id)!.s, nodes.get(id)!.g];
  const flow = matchRing(thick(drawn), thick(river), [
    [main.right[0], foot[foot.length - 1]], ...BANK[0].map(pin), [main.right[last], east[east.length - 1]], [main.left[last], east[0]], [fork, realFork],
    [side.right[side.right.length - 1], west[west.length - 1]], [side.left[side.left.length - 1], west[0]], ...BANK[1].map(pin), [main.left[0], foot[0]],
  ]);
  // Run the cut ends far out of the frame.
  for (const [k, n, so] of [['g', north, south], ['s', sch.nile[0][last][1] + 1, sch.nile[0][0][1] - 1]] as const) for (let j = 1; j < flow[k].length; j += 2) if (flow[k][j] < n) flow[k][j] -= 40; else if (flow[k][j] > so) flow[k][j] += 40;
  const islands = geo.islands.filter((i) => key(i.name.en)).map((i) => {
    const [x0, y0, x1, y1, c] = sch.islands[key(i.name.en)!], g = i.ring.map(project);
    const s: P[] = [[x0 + c, y0], [x1 - c, y0], [x1, y0 + c], [x1, y1 - c], [x1 - c, y1], [x0 + c, y1], [x0, y1 - c], [x0, y0 + c]];
    const cs = corners(s), cg = corners(g);
    return matchRing(thick(s, 0.2), g, cs.map((p, j) => [p, cg[j]]));
  });
  const s = sch.ringRoad as P[], g = geo.ringRoad.map(project), cs = corners(s), cg = corners(g);
  const across = (y: number): P => { const xs: number[] = []; river.forEach((p, i) => { const q = river[(i + 1) % river.length]; if ((p[1] - y) * (q[1] - y) < 0) xs.push(p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1])); }); return [(Math.min(...xs) + Math.max(...xs)) / 2, y]; };
  const mid = across(11), lo = across(12.5);
  return { water: flow, islands, ring: matchRing(thick(s), thick(g), cs.map((p, j) => [p, cg[j]])), river: { s: [...sch.riverName, Math.PI / 4], g: [...mid, Math.atan2(lo[1] - mid[1], lo[0] - mid[0])] } };
}
const key = (en: string) => Object.keys(sch.islands).find((k) => en.toLowerCase().includes(k) || (k === 'gezira' && /zamalek/i.test(en)) || (k === 'roda' && /rawda|manial/i.test(en)));
