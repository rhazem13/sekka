// Rebuilds src/data/geo.json from cached OpenStreetMap / Wikidata downloads. No dependencies.
//   node tools/build-geo.mjs <raw folder>
// Raw files (Overpass API output, bbox 29.70,30.75,30.45,31.95; the queries are at the bottom of this file):
//   tracks.json stations.json ring.json nile.json bus.json wd/metro.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { network } from '../src/data/network.ts';

const raw = process.argv[2];
if (!raw) throw new Error('usage: node tools/build-geo.mjs <raw folder>');
const load = f => JSON.parse(fs.readFileSync(path.join(raw, f), 'utf8'));
const osm = Object.fromEntries(['tracks', 'stations', 'ring', 'nile', 'bus'].map(f => [f, fs.existsSync(path.join(raw, f + '.json')) ? load(f + '.json').elements : []]));

// ---- where every station comes from ----
// OSM node ids (stop positions of both directions; the station is their mean) and, first, the Wikidata id to check against.
const FROM_OSM = {
  'helwan': ['Q10275853', 3755981998, 5344953912],
  'ain-helwan': ['Q10275553', 316637584, 5344953910],
  'capital-univ': ['Q10276202', 5349031094, 316637586],
  'wadi-hof': ['Q10276230', 316637588, 4978062099],
  'hadayek-helwan': ['Q10275846', 316638393, 5344953907],
  'maasara': ['Q10275721', 316638531, 5348846069],
  'tora-asmant': ['Q10276191', 5344953918, 5344953917],
  'kozzika': ['Q10275915', 5194246943, 5194246944],
  'tora-balad': ['Q10276190', 316638638, 5349031095],
  'sakanat-maadi': ['Q10276184', 2208367177, 5348846063],
  'maadi': ['Q10275942', 2208367184, 5348846065],
  'hadayek-maadi': ['Q10275845', 5348846066, 5348846067],
  'dar-salam': ['Q10275685', 316388053, 5194246948],
  'zahraa': ['Q10275725', 493207780, 5194246949],
  'mar-girgis': ['Q10275956', 316388031, 5348846064],
  'malek-saleh': ['Q10275724', 2460595904, 5349031091], // line 1; the line 4 platforms will be 215 m away
  'sayeda-zeinab': ['Q10275555', 316639686, 5349031089],
  'saad-zaghloul': ['Q10276115', 5349031085, 5349031084],
  'sadat': ['Q10276116', 5194295704, 5349031083, 5349031082, 5194295705],
  'nasser': ['Q10275821', 316641712, 4978062181, 10099279469, 10099279467],
  'orabi': ['Q10276204', 5353485468, 5353485469],
  'shohadaa': ['Q10275997', 5194295698, 5194295699, 5194295701, 5194295700],
  'ghamra': ['Q10275826', 5349031079, 316642043],
  'demerdash': ['Q10275722', 4979331190, 1642383282],
  'manshiet-sadr': ['Q10275952', 4979331196, 316642888],
  'kobri-qobba': ['Q10275913', 4979331198, 316643067],
  'hammamat-qobba': ['Q10275849', 4979331199, 316643069],
  'saray-qobba': ['Q10276140', 4979331202, 316643073],
  'hadayek-zaitoun': ['Q10275847', 4979331206, 316643077],
  'helmeyet-zaitoun': ['Q10275852', 5349031071, 5349031072],
  'matareya': ['Q10275726', 4979331216, 316643099],
  'ain-shams': ['Q10275554', 4979331217, 1642286403],
  'ezbet-nakhl': ['Q10275752', 4979331220, 316643111],
  'marg': ['Q5350666', 4979331528, 316643120],
  'new-marg': ['Q10276010', 4979331537, 316643127],
  'mounib': ['Q10275728', 5355860835, 1131555201],
  'sakiat-mekky': ['Q10276120', 9076904698, 9076904699],
  'omm-masryeen': ['Q10275830', 4979416433, 9076904700],
  'giza': ['Q10275831', 3759917281, 316631600],
  'faisal': ['Q10275754', 9076904701, 316631596],
  'cairo-univ': ['Q10276203', 9076904702, 316632489, 11926706153, 11926706152],
  'bohooth': ['Q10275604', 5355866947, 5355866946],
  'dokki': ['Q10275690', 9076904709, 9076904710],
  'opera': ['Q10275827', 4979414360, 9076904711],
  'naguib': ['Q10276001', 9076939018, 9076939019],
  'attaba': ['Q10275582', 317755256, 4979414356, 5194348150, 5194348151],
  'massara': ['Q10275969', 9076939028, 4978060988],
  'rod-farag': ['Q10276098', 9076939029, 4978060979],
  'st-teresa': ['Q18280662', 9076939031, 4978060976],
  'khalafawy': ['Q10275910', 316634827, 4978060972],
  'mezallat': ['Q10275983', 6288254841, 9076939045],
  'kolleyet-zeraa': ['Q10275916', 1641694429, 4978060958],
  'shubra-kheima': ['Q10276148', 1641694433, 9076939068],
  'adly-mansour': ['Q106678973', 9159388948, 9885252635], // metro and LRT platforms, 70 m apart
  'haykestep': ['Q106678974', 7559190660, 9076234501],
  'omar-khattab': ['Q106678975', 7559190666, 9076234491],
  'qobaa': ['Q106678976', 7559190674, 9076234476],
  'hesham-barakat': ['Q106678977', 7559190677, 7926259258],
  'nozha': ['Q106678978', 7559205785, 7926259279],
  'shams-club': ['Q106678979', 7302135245, 7302135246],
  'alf-maskan': ['Q106678980', 7302135247, 7153641095],
  'heliopolis': ['Q106678981', 7302135248, 7302135249],
  'haroun': ['Q106678982', 7308408910, 7308408911],
  'ahram': ['Q106678983', 4979511781, 2400937187],
  'koleyet-banat': ['Q106678984', 4979511774, 1654764997],
  'stadium': ['Q106678985', 4979511765, 1654760266],
  'fair-zone': ['Q18379756', 4979483255, 1654760303],
  'abbassiya': ['Q18161422', 4979483242, 1235803733],
  'abdou-pasha': ['Q18349827', 4979483239, 1235803732],
  'geish': ['Q20717306', 4979483237, 1235803723],
  'bab-shaariya': ['Q20311888', 4979483234, 1235803722],
  'maspero': ['Q106678986', 9077161247, 10099279471],
  'safaa-hegazy': ['Q106678987', 9077189601, 10099279483],
  'kit-kat': ['Q106678989', 9077189602, 10099279486],
  'sudan': ['Q106678990', 9077161277, 11495611080],
  'imbaba': ['Q10275868', 9077189581, 11495591856],
  'bohy': ['Q106678991', 9077189570, 11495591843],
  'qawmeya': ['Q106678992', 9077391794, 11495591840],
  'ring-road': ['Q106678993', 9077274203, 11495591821],
  'rod-farag-axis': ['Q106678994', 11495591794, 9077372453],
  'tawfikeya': ['Q106678995', 11926766472, 11926766473],
  'wadi-nil': ['Q106678996', 11923457958, 11923457959],
  'gamaet-dowal': ['Q106678997', 11923472282, 11923472281],
  'bulaq-dakrour': ['Q106678998', 11923472302, 11923472312],
  'mre-stadium': [8153781067, 12206899290],
  'mre-hesham-barakat': [13691445047, 13691445046],
  'mre-azhar': [12206848818, 12206848819],
  'mre-7th': [12206826987, 12206826988],
  'mre-ahmed-ismail': [12206833925, 12206833926],
  'mre-jehan': [12206732996, 12206732997],
  'mre-tantawi': [12206762833, 12206762834],
  'mre-one-ninety': [12206733005, 12206733004],
  'mre-air-force': [12206759934, 12206697336],
  'mre-narges': [12206666398, 12206666397],
  'mre-investors': [12206658463, 12206658462],
  'mre-lotus': [12204816178, 12204816177],
  'mre-golden': [12204802781, 12204802780],
  'mre-beit-watan': [12204780997, 12204780998],
  'mre-fattah': [12204760500, 12204760499],
  'mre-r1': [12204707793, 12204707792],
  'mre-r2': [8153887878, 12204707225],
  'mre-cbd': [12204710521, 12204710522],
  'arts-culture': [9885200015, 12250242532], // LRT and monorail platforms, 620 m apart: this is the middle
  'mre-gov': [8153887924, 12204679423],
  'mre-masr-mosque': [12204326294, 12204326295],
  'mre-justice': [9887149546, 12204487645],
  // west monorail: stop positions, `ref` 13 to 1 in OSM
  'mrw-new-october': [12208793212, 12208793213],
  'mrw-industrial': [12208732870, 12208732871],
  'mrw-sadat': [12208735923, 12208735924],
  'mrw-city-authority': [12208713564, 12208713565],
  'mrw-engineers': [12208697214, 12208697215],
  'mrw-nile-univ': [12208676431, 12208676432],
  'mrw-hyper-one': [9415748492, 12208657093],
  'mrw-desert-road': [11807609984, 12208643140],
  'mrw-mansoureya': [12208612566, 11807617875],
  'mrw-maryoteya': [12208596457, 11807604167],
  'mrw-ring-road': [12799901547, 12799901548],
  'mrw-bashteel': [12208556757, 11807573541],
  // line 4: mapped as construction, mostly unnamed; matched by order along the line between Giza and the west end
  'm4-hadayek-ashgar': [13484506015],
  'm4-hadayek-ahram': [13481579129],
  'm4-nasr': [13484506013],
  'm4-gem': [13484506020],
  'm4-remaya': [13481579124],
  'm4-pyramids': [13484506021],
  'm4-maryoteya': [13484506022],
  'm4-arish': [13484506023],
  'm4-matbaa': [13484506024],
  'm4-talbeya': [13481565297],
  'm4-madkour': [13484506025],
  'm4-mesaha': [13484506026],
  'm4-giza-square': [13484506027],
  'm4-manial': [13484506028],
  // LRT
  'lrt-obour': [9885252630],
  'lrt-mostakbal': [9885252628],
  'lrt-shorouk': [9885252631],
  'lrt-new-heliopolis': [9885252634],
  'lrt-badr': [9885252627],
  'lrt-industrial': [9885252617],
  'lrt-knowledge': [9885252618],
  'lrt-robaiky': [9885200016],
  'lrt-hadayek': [9885199998],
  'lrt-airport': [9885200014],
  // capital extension: unnamed in OSM, matched by order
  'lrt-cathedral': [12205083326, 12205083327],
  'lrt-command': [11427695952, 12205079573],
  'lrt-sports': [12205083324, 12205083325],
  'lrt-central': [12252407836],
};
// Positions worked out by hand; every one is approximate and says why.
const MANUAL = {
  // line 4: last station has no node; this is the east end of the mapped tunnel
  'm4-fustat': [31.24700, 30.01450],
  // LRT phase 4, not in OSM as stations. The decree gives 8.5 km at grade north to West of Ramadan, then 7.5 km elevated
  // east to the City Center; the first is where the mapped works leave the ground, the other two are measured off. +-2 km.
  'lrt-west-ramadan': [31.63310, 30.29450],
  'lrt-ramadan': [31.67300, 30.29650],
  'lrt-ramadan-center': [31.71000, 30.29750],
  // BRT, clockwise. "mapped" = the station itself is in OSM. The rest: the road, steps or bridge on the ring road that the
  // passenger guide (shbabbek.com/show/288276) names for the station. +-300 m unless noted.
  'brt-alex-agri': [31.22980, 30.14918], // mapped: the busway loop at the Alexandria Agricultural Road
  'brt-ahmed-abdelrahim': [31.24050, 30.14983], // Sharqaweya canal, Manti
  'brt-shubra-banha': [31.25350, 30.14965], // Shubra-Banha Street and freeway, Om Bayoumi
  'brt-bahtim': [31.27865, 30.15640], // the only footbridge there; Bahtim is the only phase 1 stop here with a bridge
  'brt-mostorod': [31.30600, 30.16295], // east end of the Ismailia canal bridge
  'brt-khosous': [31.32250, 30.16332], // Khosous drain and Al Amir
  'brt-marg': [31.33690, 30.16315], // New Marg bus station; the guide says 300 m from New El Marg metro
  'brt-naguib': [31.36000, 30.16610], // El Qalag exit. +-600 m
  'brt-zakah': [31.38350, 30.16600], // Marg Axis, Moassaset El Zakah stop, Abu Sir. +-500 m
  'brt-orabi': [31.40200, 30.16010], // Ibrahim El Orabi Axis
  'brt-salam': [31.40860, 30.15500], // Salam terminal and its steps
  'brt-suez': [31.43535, 30.07945], // mapped
  'brt-academy': [31.41221, 30.05524], // mapped
  'brt-tantawi': [31.40059, 30.01478], // mapped
  'brt-golf': [31.39660, 30.00090], // over the Golf tunnel at the Gamal Abdel Nasser Axis
  'brt-sokhna': [31.35600, 29.97875], // old Ain Sokhna Road and the Kattameya tunnel. +-600 m
  'brt-maadi': [31.34150, 29.98170], // between Sama Tower and Baron. +-400 m
  'brt-zahraa-maadi': [31.31950, 29.98400], // Carrefour Maadi
  'brt-mokattam': [31.30870, 29.98690], // Hadaba El Wosta entrance
  'brt-autostrad': [31.28400, 29.99195], // El Nasr Road (Autostrad), Saqr Quraish
  'brt-algeria': [31.27220, 29.99060], // Algeria Street extension
  'brt-imamein': [31.25130, 29.99210], // El Imamein Street
  'brt-zahraa': [31.23360, 29.99140], // Dar El Salam Street, Athar El Nabi; the guide says 700 m from the metro
  'brt-bahr-aazam': [31.21400, 29.98685], // El Bahr El Aazam Street; the guide says 700 m from El Mounib metro
  'brt-omraneya': [31.20635, 29.98535], // Omraneya steps, Zomor canal axis
  'brt-talbeya': [31.18855, 29.98680], // Talbeya steps
  'brt-maryoteya': [31.17370, 29.97590], // Amr Ibn El Aas Axis and the Maryoteya canal, on the Fayoum branch
  'brt-mansoureya': [31.15440, 29.95518], // Mansoureya Road and canal
  'brt-sun-capital': [31.10180, 29.94550], // ring road and Fayoum Road. +-500 m
};

// ---- small geometry kit (flat metres are fine at this size) ----
const KX = 96486 * Math.cos(30.05 * Math.PI / 180) / Math.cos(30 * Math.PI / 180), KY = 110850;
const dist = (a, b) => Math.hypot((a[0] - b[0]) * KX, (a[1] - b[1]) * KY);
const length = l => l.reduce((s, p, i) => i ? s + dist(l[i - 1], p) : 0, 0);
const round = p => [+p[0].toFixed(5), +p[1].toFixed(5)];
const pts = g => g.map(p => [p.lon, p.lat]);
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
/** Nearest point on segment a-b to p. */
function foot(p, a, b) {
  const dx = (b[0] - a[0]) * KX, dy = (b[1] - a[1]) * KY, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * KX * dx + (p[1] - a[1]) * KY * dy) / l2)) : 0;
  return { t, at: [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])] };
}
/** Douglas-Peucker, tolerance in metres. */
function simplify(l, tol) {
  if (l.length < 3) return l;
  let far = 0, k = 0;
  for (let i = 1; i < l.length - 1; i++) { const d = dist(l[i], foot(l[i], l[0], l.at(-1)).at); if (d > far) { far = d; k = i; } }
  return far <= tol ? [l[0], l.at(-1)] : [...simplify(l.slice(0, k + 1), tol).slice(0, -1), ...simplify(l.slice(k), tol)];
}
function simplifyRing(r, tol) { // split at the point farthest from the start so both halves have a real chord
  let k = 0; r.forEach((p, i) => { if (dist(p, r[0]) > dist(r[k], r[0])) k = i; });
  return [...simplify(r.slice(0, k + 1), tol).slice(0, -1), ...simplify(r.slice(k), tol)];
}
const areaKm2 = r => Math.abs(r.reduce((s, p, i) => i ? s + r[i - 1][0] * p[1] - p[0] * r[i - 1][1] : 0, 0) / 2 * KX * KY / 1e6);

// ---- station positions ----
const nodeAt = new Map();
for (const e of Object.values(osm).flat()) {
  if (e.type === 'node') nodeAt.set(e.id, [e.lon, e.lat]);
  if (e.type === 'relation') for (const m of e.members ?? []) if (m.type === 'node' && m.lon) nodeAt.set(m.ref, [m.lon, m.lat]);
}
const mean = a => [0, 1].map(k => a.reduce((s, p) => s + p[k], 0) / a.length);
const stations = {}, qid = {};
for (const id of Object.keys(network.stations)) {
  if (FROM_OSM[id]) {
    const refs = FROM_OSM[id].filter(x => typeof x === 'number');
    qid[id] = FROM_OSM[id].find(x => typeof x === 'string');
    const at = refs.map(r => { if (!nodeAt.has(r)) throw new Error(`${id}: OSM node ${r} is not in the raw files`); return nodeAt.get(r); });
    stations[id] = round(mean(at));
  } else if (MANUAL[id]) stations[id] = round(MANUAL[id]);
}

// ---- tracks: shortest way along the real rails between two stations ----
const ways = osm.tracks.filter(e => e.type === 'way');
const byRelation = (...ids) => { const w = new Set(osm.tracks.filter(e => e.type === 'relation' && ids.includes(e.id)).flatMap(r => r.members.filter(m => m.type === 'way').map(m => m.ref))); return ways.filter(e => w.has(e.id)); };
const isRing = e => e.type === 'way' && e.tags.ref === '516'; // the bridges and tunnels carry other names but the same number
const isBusway = e => e.type === 'way' && e.tags.highway === 'busway';
const RAILS = {
  m1: byRelation(421705, 2826217), m2: byRelation(421706, 7927231), m3: byRelation(2063304, 7686561, 17625744, 17625746),
  m4: ways.filter(e => e.tags.construction === 'subway'),
  lrt: ways.filter(e => e.tags.railway === 'light_rail' || e.tags.construction === 'light_rail'),
  mre: byRelation(13186211, 20384125),
  mrw: ways.filter(e => e.tags.railway === 'monorail' && e.geometry[0].lon < 31.21),
  brt: osm.ring.filter(e => isRing(e) || isBusway(e)),
};
/** Undirected graph of the ways, with every station hooked to each way within `reach` metres. */
function graph(lines, ids, reach) {
  const adj = new Map(), key = p => p[0].toFixed(7) + ',' + p[1].toFixed(7), at = new Map();
  const link = (a, b, w) => { for (const [x, y] of [[a, b], [b, a]]) { if (!adj.has(x)) adj.set(x, []); adj.get(x).push([y, w]); } };
  const node = p => { const k = key(p); at.set(k, p); return k; };
  for (const l of lines) {
    const cuts = []; // [segment, t, point, station, metres off the track]
    for (const id of ids) {
      let best; // closest point of this way
      for (let i = 1; i < l.length; i++) { const f = foot(stations[id], l[i - 1], l[i]), d = dist(f.at, stations[id]); if (!best || d < best[4]) best = [i, f.t, f.at, id, d]; }
      if (best[4] <= reach) cuts.push(best);
    }
    cuts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let prev = l[0], c = 0;
    for (let i = 1; i < l.length; i++) {
      for (; c < cuts.length && cuts[c][0] === i; c++) {
        const [, , p, id, d] = cuts[c];
        if (!same(prev, p)) link(node(prev), node(p), dist(prev, p));
        link('#' + id, node(p), 5 * d); prev = p; // 5x: leave the track as close to the station as possible
      }
      if (!same(prev, l[i])) link(node(prev), node(l[i]), dist(prev, l[i]));
      prev = l[i];
    }
  }
  return { adj, at };
}
function route(g, a, b) {
  const from = '#' + a, to = '#' + b, best = new Map([[from, 0]]), back = new Map(), done = new Set(), heap = [[0, from]];
  const swap = (i, j) => { [heap[i], heap[j]] = [heap[j], heap[i]]; };
  while (heap.length) {
    const [d, n] = heap[0], last = heap.pop();
    if (heap.length) { heap[0] = last; for (let i = 0; ;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === i) break; swap(i, m); i = m; } }
    if (done.has(n)) continue;
    done.add(n);
    if (n === to) { const l = []; for (let k = back.get(to); k !== from; k = back.get(k)) l.unshift(g.at.get(k)); return l; }
    for (const [m, w] of g.adj.get(n) ?? []) {
      if (m[0] === '#' && m !== to || done.has(m) || d + w >= (best.get(m) ?? Infinity)) continue;
      best.set(m, d + w); back.set(m, n); heap.push([d + w, m]);
      for (let i = heap.length - 1; i && heap[i][0] < heap[(i - 1) >> 1][0]; i = (i - 1) >> 1) swap(i, (i - 1) >> 1);
    }
  }
}
/** First and last point become the station itself; track points right beside it go, so there is no hook. */
function pin(l, a, b, tol) {
  const A = stations[a], B = stations[b], ra = 40 + 1.5 * dist(A, l[0]), rb = 40 + 1.5 * dist(B, l.at(-1));
  return simplify([A, ...l.filter(p => dist(p, A) > ra && dist(p, B) > rb), B], tol).map(round);
}
// Pieces missing in OSM: points to pass through instead of a bare straight line.
const GAPS = { 'lrt-shorouk|lrt-new-heliopolis': [[31.62590, 30.18197], [31.63955, 30.18362]] };
const tracks = {}, straight = [];
for (const [lineId, line] of Object.entries(network.lines)) {
  const ids = [...new Set(line.patterns.flatMap(p => p.stations))].filter(id => stations[id]);
  const g = graph(RAILS[lineId].map(e => pts(e.geometry)), ids, 400);
  for (const p of line.patterns) for (let i = 1; i < p.stations.length; i++) {
    const [a, b] = [p.stations[i - 1], p.stations[i]], k = `${a}|${b}`;
    if (tracks[k] || !stations[a] || !stations[b]) continue;
    const l = route(g, a, b);
    if (l?.length) tracks[k] = pin(l, a, b, 25);
    else { tracks[k] = [stations[a], ...GAPS[k] ?? [], stations[b]]; straight.push(k); }
  }
}

// ---- ring road: one closed loop ----
// Corner points of the loop, only to keep the shortest way on it and off the Fayoum road and tourist road spurs.
const LOOP = [[31.2298, 30.1492], [31.337, 30.1632], [31.4225, 30.1478], [31.4465, 30.105], [31.4122, 30.0552], [31.385, 30.0], [31.30, 29.985], [31.2235, 29.983], [31.158, 29.985], [31.145, 30.015], [31.172, 30.06], [31.201, 30.11]];
const loopIds = LOOP.map((p, i) => { stations['loop' + i] = p; return 'loop' + i; });
const loopGraph = graph(osm.ring.filter(isRing).map(e => pts(e.geometry)), loopIds, 600);
let ringRoad = [];
for (let i = 0; i < LOOP.length; i++) {
  const l = route(loopGraph, loopIds[i], loopIds[(i + 1) % LOOP.length]);
  if (!l) throw new Error(`ring road: no way from ${LOOP[i]} to ${LOOP[(i + 1) % LOOP.length]}`);
  ringRoad.push(...l);
}
for (const id of loopIds) delete stations[id];
ringRoad = simplifyRing([...ringRoad, ringRoad[0]], 60).map(round);

// ---- Nile ----
const FRAME = [30.75, 29.70, 31.95, 30.45]; // west, south, east, north
/** Outline of touching polygons: edges used twice are inner borders and drop out, the rest is chained into rings. */
function outline(lines) {
  const edges = new Map(), from = new Map();
  for (const l of lines) for (let i = 1; i < l.length; i++) {
    const k = [l[i - 1], l[i]].map(String).sort().join('|');
    edges.has(k) ? edges.delete(k) : edges.set(k, [l[i - 1], l[i]]);
  }
  for (const [k, e] of edges) for (const p of e) { if (!from.has(String(p))) from.set(String(p), []); from.get(String(p)).push(k); }
  const out = [];
  while (edges.size) {
    const [first, e] = edges.entries().next().value, r = [...e];
    edges.delete(first);
    while (!same(r[0], r.at(-1))) {
      const k = from.get(String(r.at(-1))).find(k => edges.has(k));
      if (!k) throw new Error(`river outline does not close at ${r.at(-1)}`);
      const [p, q] = edges.get(k); edges.delete(k); r.push(same(p, r.at(-1)) ? q : p);
    }
    out.push(r);
  }
  return out;
}
/** Cut a ring to the frame (Sutherland-Hodgman). */
function clip(r) {
  for (const [k, lim, sign] of [[0, FRAME[0], 1], [1, 29.72, 1], [0, FRAME[2], -1], [1, 30.40, -1]]) {
    const inside = p => (p[k] - lim) * sign >= 0, out = [];
    for (let i = 0; i < r.length; i++) {
      const a = r[(i + r.length - 1) % r.length], b = r[i];
      if (inside(a) !== inside(b)) { const t = (lim - a[k]) / (b[k] - a[k]); out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
      if (inside(b)) out.push(b);
    }
    r = out;
    if (!r.length) return r;
  }
  return same(r[0], r.at(-1)) ? r : [...r, r[0]];
}
const relWays = (id, role) => osm.nile.find(e => e.type === 'relation' && e.id === id)?.members.filter(m => m.type === 'way' && m.role === role && m.geometry) ?? [];
const RIVER = [2063663, 2063734, 2063784]; // main channel, Rosetta branch, Damietta branch: they share their border ways
const nile = outline(RIVER.flatMap(id => relWays(id, 'outer')).map(m => pts(m.geometry)))
  .map(clip).filter(r => r.length > 3 && areaKm2(r) > 0.5).sort((a, b) => areaKm2(b) - areaKm2(a)).map(r => simplifyRing(r, 40).map(round));
const ISLANDS = { // OSM way id: names
  42409050: { ar: 'الزمالك', en: 'Gezira (Zamalek)' },
  24763856: { ar: 'الروضة', en: 'Roda' },
  24861924: { ar: 'الوراق', en: 'Warraq' },
  24685098: { ar: 'الدهب', en: 'Dahab' },
  24862009: { ar: 'القراطيين', en: 'Qaratiyyin' },
};
const islands = Object.entries(ISLANDS).map(([id, name]) => ({ name, ring: simplifyRing(pts(osm.nile.find(e => e.id === +id).geometry), 25).map(round) }));

const landmarks = [
  { id: 'pyramids', name: { ar: 'الأهرامات', en: 'Pyramids' }, at: [31.13258, 29.97758] },
  { id: 'gem', name: { ar: 'المتحف الكبير', en: 'Grand Egyptian Museum' }, at: [31.11924, 29.99457] },
  { id: 'tower', name: { ar: 'برج القاهرة', en: 'Cairo Tower' }, at: [31.22431, 30.04603] },
  { id: 'azhar', name: { ar: 'الجامع الأزهر', en: 'Al-Azhar Mosque' }, at: [31.26268, 30.04573] },
  { id: 'citadel', name: { ar: 'القلعة', en: 'Citadel' }, at: [31.26140, 30.02940] },
  { id: 'mokattam', name: { ar: 'المقطم', en: 'Mokattam' }, at: [31.30000, 30.01500] },
  { id: 'airport', name: { ar: 'مطار القاهرة', en: 'Cairo Airport' }, at: [31.40100, 30.11900] },
  { id: 'iconic', name: { ar: 'البرج الأيقوني', en: 'Iconic Tower' }, at: [31.69381, 30.01308] },
];

const geo = {
  source: '© OpenStreetMap contributors (stations, tracks, roads, Nile). Positions checked against Wikidata.',
  licence: 'OpenStreetMap: ODbL 1.0, https://www.openstreetmap.org/copyright. Wikidata: CC0 1.0.',
  checked: '2026-12-22', stations, tracks, nile, islands, ringRoad, landmarks,
};
// One entry per line, so a rebuild gives a readable diff.
const rows = o => Array.isArray(o) ? '[\n' + o.map(v => JSON.stringify(v)).join(',\n') + '\n]' : '{\n' + Object.entries(o).map(([k, v]) => JSON.stringify(k) + ':' + JSON.stringify(v)).join(',\n') + '\n}';
const text = '{\n' + Object.entries(geo).map(([k, v]) => `"${k}":${typeof v === 'string' || k === 'ringRoad' ? JSON.stringify(v) : rows(v)}`).join(',\n') + '\n}\n';
const out = fileURLToPath(new URL('../src/data/geo.json', import.meta.url));
fs.writeFileSync(out, text);
console.log(`geo.json ${(text.length / 1024).toFixed(1)} KB, ${Object.keys(stations).length} stations, ${Object.keys(tracks).length} tracks, nile ${nile.map(r => r.length)}, ring road ${ringRoad.length} points ${(length(ringRoad) / 1000).toFixed(1)} km`);
if (straight.length) console.log('no track in OSM, straight line used:', straight.join(' '));

// ---- self-checks ----
const errors = [], notes = [];
const bad = (ok, msg) => { if (!ok) errors.push(msg); };
for (const id of Object.keys(network.stations)) {
  const p = stations[id];
  bad(p && p[0] > FRAME[0] && p[0] < FRAME[2] && p[1] > FRAME[1] && p[1] < FRAME[3], `${id}: no position inside the frame`);
}
for (const id of [...Object.keys(FROM_OSM), ...Object.keys(MANUAL)]) bad(network.stations[id], `${id}: has a position but is not in network.ts`);
const PUBLISHED = { m1: 44.3, m2: 21.6, m3: 41.2, m4: 19, lrt: 70, mre: 56.5, mrw: 42, brt: 75 };
for (const [lineId, line] of Object.entries(network.lines)) {
  const used = new Set(); let km = 0;
  for (const p of line.patterns) for (let i = 1; i < p.stations.length; i++) {
    const [a, b] = [p.stations[i - 1], p.stations[i]], name = `${lineId} ${a}|${b}`;
    const t = tracks[`${a}|${b}`] ?? tracks[`${b}|${a}`]?.toReversed();
    if (!t) { errors.push(`${name}: no track`); continue; }
    bad(same(t[0], stations[a]) && same(t.at(-1), stations[b]), `${name}: track does not end at its stations`);
    const crow = dist(stations[a], stations[b]), len = length(t);
    bad(crow <= (line.system === 'metro' ? 3500 : 18000), `${name}: ${Math.round(crow)} m apart`);
    bad(crow > 300, `${name}: only ${Math.round(crow)} m apart`);
    if (len > 1.25 * crow) notes.push(`${name}: track ${Math.round(len)} m, straight ${Math.round(crow)} m, x${(len / crow).toFixed(2)}`);
    bad(len <= 1.6 * crow, `${name}: track is ${(len / crow).toFixed(2)} times the straight distance`);
    for (let j = 1; j < t.length - 1; j++) { // a real line never turns back on itself
      const [u, v] = [t[j - 1], t[j + 1]].map(q => [(q[0] - t[j][0]) * KX, (q[1] - t[j][1]) * KY]);
      bad((u[0] * v[0] + u[1] * v[1]) / Math.hypot(...u) / Math.hypot(...v) < 0.5, `${name}: track turns back at ${t[j]}`);
    }
    if (i > 1) { // stations in order: the one before must be farther away than the next one is from here, or the angle must open forward
      const o = stations[p.stations[i - 2]];
      const [u, v] = [o, stations[b]].map(q => [(q[0] - stations[a][0]) * KX, (q[1] - stations[a][1]) * KY]);
      bad((u[0] * v[0] + u[1] * v[1]) / Math.hypot(...u) / Math.hypot(...v) < 0.75, `${name}: line doubles back at ${a}, wrong order?`);
    }
    const k = [a, b].sort().join('|'); const later = lineId === 'lrt' && [a, b].some(id => network.stations[id].building || id === 'lrt-cathedral'); // the 70 km are the 12 stations of 2022
    if (!used.has(k) && !later) { used.add(k); km += len / 1000; }
  }
  console.log(`${lineId.padEnd(4)} ${km.toFixed(1).padStart(6)} km, published ${PUBLISHED[lineId]}`);
}
const turn = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
const cross = (a, b, c, d) => turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;
for (const [name, r] of [...nile.map((r, i) => [`nile ${i}`, r]), ...islands.map(i => [i.name.en, i.ring]), ['ring road', ringRoad]]) {
  bad(r.length > 3 && same(r[0], r.at(-1)), `${name}: ring is not closed`);
  for (let i = 1; i < r.length; i++) for (let j = i + 2; j < r.length; j++) bad(!cross(r[i - 1], r[i], r[j - 1], r[j]), `${name}: outline crosses itself at ${r[i]}`);
}
if (fs.existsSync(path.join(raw, 'wd/metro.json'))) {
  const wd = Object.fromEntries(load('wd/metro.json').results.bindings.map(b => [b.item.value.split('/').pop(), b.coord.value.match(/[\d.]+/g).map(Number)]));
  for (const [id, q] of Object.entries(qid)) if (q) { if (!wd[q]) notes.push(`${id}: ${q} has no position in Wikidata`); else if (dist(wd[q], stations[id]) > 150) notes.push(`${id}: ${Math.round(dist(wd[q], stations[id]))} m from Wikidata ${q}`); }
}
console.log(notes.join('\n'));
if (errors.length) { console.error(`\n${errors.length} PROBLEMS\n` + errors.join('\n')); process.exit(1); }
console.log('all checks passed');

/* Raw files: POST each query as `data=` to https://overpass-api.de/api/interpreter, one at a time, and save it under the name given.

--- tracks.json
[out:json][timeout:90][maxsize:268435456][bbox:29.70,30.75,30.45,31.95];
(
 way[railway=subway];
 way[railway=light_rail];
 way[railway=monorail];
 way[railway=construction];
 way[railway=proposed];
 relation[route=subway];
 relation[route=light_rail];
 relation[route=monorail];
);
out body geom;

--- stations.json
[out:json][timeout:90][maxsize:268435456][bbox:29.70,30.75,30.45,31.95];
(
 nwr[railway=station];
 nwr[railway=halt];
 node[railway=stop];
 nwr[public_transport=station];
 nwr["construction:railway"];
 nwr["proposed:railway"];
 nwr[railway=construction][name];
);
out tags center geom;

--- ring.json
[out:json][timeout:90][maxsize:268435456][bbox:29.92,31.03,30.20,31.50];
(
 way[highway=motorway];
 way[highway=trunk];
 way[highway=busway];
);
out body geom;

--- nile.json
[out:json][timeout:90][maxsize:268435456][bbox:29.70,30.75,30.45,31.95];
(
 way[natural=water][water=river];
 relation[natural=water][water=river];
 way[waterway=riverbank];
 relation[waterway=riverbank];
 way[place=island]; relation[place=island]; way[place=islet][name];
);
out body geom;

--- bus.json
[out:json][timeout:90][maxsize:268435456][bbox:29.70,30.75,30.45,31.95];
(
 nwr[amenity=bus_station];
 nwr[highway=bus_stop];
 nwr[public_transport=platform];
 way[highway=busway];
 relation[route=bus][name~"BRT|ترددي"];
 relation[route=bus][network~"BRT|ترددي"];
);
out body geom;

--- wd/metro.json: https://query.wikidata.org/sparql, header `Accept: application/sparql-results+json`; put the Q ids of FROM_OSM in VALUES
SELECT ?item ?coord WHERE { VALUES ?item { wd:Q10275853 } ?item wdt:P625 ?coord . }
*/
