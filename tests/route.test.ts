import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildGraph, changeAt, fareFor, hoursFor, planTrip, runsAt } from '../src/core/route.ts';
import { network } from '../src/data/network.ts';
import type { Line, LineId, Network, Station, StationId, SystemId, Trip } from '../src/data/types.ts';

/** "m1 a>b, walk b>c": the legs of a trip in one line. */
const say = (t?: Trip) => t?.legs.map((l) => l.kind === 'ride' ? `${l.line} ${l.stops[0]}>${l.stops.at(-1)}` : `walk ${l.from}>${l.to}`).join(', ');

// ---- A made-up network where every number can be worked out by hand: 60 km/h and 2 km, so 2 minutes a hop.
//
//   m1   a - x - (n) - y - b      n is being built; a parallel monorail a - b takes 6 minutes
//   m2       c - x - y - d        a slow bus a - d takes 26 minutes
//   lrt  b - e - t
//   m3   t - u - k - p  and  t - u - k - q
//   m4   w - v, on foot from b

const line = (system: SystemId, ...patterns: string[]) => ({
  ar: '', en: '', color: '', system, speedKmh: 60, headway: { peak: 2, offPeak: 10 }, hours: { first: '', last: '' },
  patterns: patterns.map((p) => ({ status: 'open', stations: p.split(' ') })),
}) as Line;
const small: Network = {
  checked: '', sources: {}, changeMinutes: { default: 4, k: 3 },
  stations: Object.fromEntries([...'axnybcdetukpqwv'].map((id) => [id, { ar: id, en: id, ...(id === 'n' && { building: true }) } as Station])),
  lines: {
    m1: line('metro', 'a x n y b'), m2: line('metro', 'c x y d'), m3: line('metro', 't u k p', 't u k q'), m4: line('metro', 'w v'),
    lrt: line('lrt', 'b e t'), mre: line('monorail', 'a b'), brt: line('brt', 'a d'),
  } as unknown as Record<LineId, Line>,
  walks: [{ a: 'b', b: 'w', meters: 500, minutes: 7, official: true }],
  fares: {
    metro: { countsBoarding: false, tiers: [{ upTo: 2, egp: 5 }, { upTo: 4, egp: 8 }] },
    lrt: { countsBoarding: true, tiers: [{ upTo: 2, egp: 10 }, { upTo: 3, egp: 15 }] },
    monorail: { countsBoarding: false, tiers: [{ upTo: 9, egp: 40 }] }, brt: { countsBoarding: false, tiers: [{ upTo: 9, egp: 3 }] },
  },
};
const long: Record<string, number> = { ab: 6, ba: 6, ad: 26, da: 26 };
const smallGraph = buildGraph(small, (a, b) => long[a + b] ?? 2);
const go = (from: string, to: string) => planTrip(smallGraph, from, to);

test('changes at the first shared station, and offers the trip without a change second', () => {
  const [first, second, ...rest] = go('a', 'd');
  assert.equal(say(first), 'm1 a>x, m2 x>d');
  assert.deepEqual([first!.minutes, first!.changes, first!.stops], [5 + 2 + 4 + 5 + 4, 1, 3]);
  assert.equal(say(second), 'brt a>d');
  assert.deepEqual([second!.minutes, second!.changes, rest.length], [31, 0, 0]);
});

test('no second trip when it takes more than 1.6 times the first', () => {
  const slower = buildGraph(small, (a, b) => a + b === 'ad' ? 28 : long[a + b] ?? 2);
  assert.deepEqual(planTrip(slower, 'a', 'd').map(say), ['m1 a>x, m2 x>d']);
});

test('of two equal interchanges, the one with fewer stops', () => {
  const open = { ...small, stations: { ...small.stations, n: { ar: 'n', en: 'n' } } };
  const tie = buildGraph(open, (a, b) => long[a + b] ?? (a + b === 'xy' || a + b === 'yx' ? 4 : 2));
  assert.equal(say(planTrip(tie, 'a', 'd')[0]), 'm1 a>x, m2 x>d');
  assert.equal(say(planTrip(tie, 'd', 'a')[0]), 'm2 d>x, m1 x>a');
});

test('offers a clearly cheaper trip second', () => {
  assert.deepEqual(go('a', 'b').map((t) => [say(t), t.minutes, t.fare.total]), [['mre a>b', 11, 40], ['m1 a>b', 13, 8]]);
});

test('passes a station that is not open, without counting it', () => {
  const [t] = go('a', 'y');
  assert.deepEqual(t!.legs, [{ kind: 'ride', line: 'm1', stops: ['a', 'x', 'y'], path: ['a', 'x', 'n', 'y'], towards: ['b'], wait: 5, minutes: 6 }]);
  assert.deepEqual([t!.stops, t!.fare.total], [2, 5]);
  assert.deepEqual([go('a', 'n'), go('n', 'a'), go('a', 'a'), go('a', 'nowhere')], [[], [], [], []]);
});

test('two patterns: half the wait on the trunk, a real change at the fork', () => {
  const ride = (from: string, to: string) => { const l = go(from, to)[0]!.legs[0]!; return l.kind === 'ride' && [l.wait, l.towards]; };
  assert.deepEqual(ride('t', 'k'), [5, ['p', 'q']]);
  assert.deepEqual(ride('k', 't'), [5, ['t']]);
  assert.deepEqual(ride('t', 'q'), [10, ['q']]);
  const [t, ...rest] = go('p', 'q');
  assert.equal(say(t), 'm3 p>k, m3 k>q');
  assert.deepEqual([t!.minutes, t!.changes, t!.fare, rest.length], [10 + 2 + 3 + 10 + 2, 1, { total: 5, parts: [{ system: 'metro', stops: 2, egp: 5 }] }, 0]);
});

test('one ticket per system, a new one after leaving it or walking', () => {
  const [far] = go('c', 'p');
  assert.equal(say(far), 'm2 c>y, m1 y>b, lrt b>t, m3 t>p');
  assert.deepEqual(far!.fare, { total: 8 + 15 + 8, parts: [{ system: 'metro', stops: 3, egp: 8 }, { system: 'lrt', stops: 2, egp: 15 }, { system: 'metro', stops: 3, egp: 8 }] });
  assert.equal(far!.minutes, 5 + 4 + 4 + 5 + 2 + 4 + 5 + 4 + 4 + 10 + 6);
  const [walked] = go('x', 'v');
  assert.equal(say(walked), 'm1 x>b, walk b>w, m4 w>v');
  assert.deepEqual([walked!.minutes, walked!.changes, walked!.fare.parts.map((p) => p.stops), walked!.fare.total], [5 + 6 + 7 + 5 + 2, 1, [2, 1], 5 + 5]);
});

test('a ticket costs the shortest way between its gates, whatever way the trip takes', () => {
  const open = buildGraph({ ...small, stations: { ...small.stations, n: { ar: 'n', en: 'n' } } }, (a, b) => long[a + b] ?? 2);
  const [t] = planTrip(open, 'a', 'y'); // a x n y is 3 stops, a x y with a change is 2
  assert.deepEqual([say(t), t!.stops, t!.fare.total], ['m1 a>y', 3, 5]);
});

test('a line that stops after midnight, or before', () => {
  const at = (first: string, last: string) => ['04:59', '05:00', '23:40', '00:20', '00:31'].map((t) => runsAt({ first, last }, +t.slice(0, 2) * 60 + +t.slice(3)));
  assert.deepEqual(at('05:00', '23:40'), [false, true, true, false, false]);
  assert.deepEqual(at('05:00', '00:30'), [false, true, true, true, false]);
  assert.deepEqual(at('05:00', '24:30'), at('05:00', '00:30'));
});

test('the far end of a line can close earlier', () => {
  const l = { ...line('monorail', 'a b c d'), hours: { first: '06:00', last: '22:15', far: { beyond: 'b', last: '19:15' } } };
  const last = (...stops: string[]) => hoursFor(l, stops).last;
  assert.deepEqual([last('a', 'b'), last('b'), last('b', 'c'), last('d', 'c', 'b', 'a'), last('c')], ['22:15', '22:15', '19:15', '19:15', '19:15']);
});

test('BRT fares count the stations still closed, as on the published list', () => {
  const egp = (to: StationId) => plan('brt-bahr-aazam', to).find((t) => t.legs.length === 1)?.fare.total;
  assert.deepEqual(['brt-zahraa', 'brt-mokattam', 'brt-salam', 'brt-zakah', 'brt-khosous', 'brt-alex-agri', 'brt-sun-capital'].map(egp), [5, 10, 15, 20, 25, 30, 10]);
});

test('fare tiers at their edges', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => fareFor(small, 'metro', n)), [5, 5, 8, 8, 8]);
  assert.deepEqual([1, 2, 3].map((n) => fareFor(small, 'lrt', n)), [10, 15, 15]);
});

// ---- The real network, 1.2 km a hop. Known trips: change stations and directions on the ground, December 2026.

const graph = buildGraph(network, () => 1.2);
const plan = (from: StationId, to: StationId) => planTrip(graph, from, to);
const towards = (t: Trip) => t.legs.map((l) => l.kind === 'ride' ? l.towards : []);
const hops = (id: LineId, a: StationId, b: StationId) => {
  const { stations } = network.lines[id].patterns.find((p) => p.status === 'open' && p.stations.includes(a) && p.stations.includes(b))!;
  return Math.abs(stations.indexOf(a) - stations.indexOf(b));
};

test('known metro trips', () => {
  const [giza] = plan('helwan', 'giza');
  assert.equal(say(giza), 'm1 helwan>sadat, m2 sadat>giza');
  assert.deepEqual(towards(giza!), [['new-marg'], ['mounib']]);
  const stops = hops('m1', 'helwan', 'sadat') + hops('m2', 'sadat', 'giza');
  assert.equal(giza!.stops, stops);
  assert.deepEqual(giza!.fare.parts, [{ system: 'metro', stops, egp: fareFor(network, 'metro', stops) }]);

  const [marg] = plan('shubra-kheima', 'marg');
  assert.equal(say(marg), 'm2 shubra-kheima>shohadaa, m1 shohadaa>marg');
  assert.deepEqual(towards(marg!), [['mounib'], ['new-marg']]);

  const [fork] = plan('rod-farag-axis', 'cairo-univ');
  assert.equal(say(fork), 'm3 rod-farag-axis>kit-kat, m3 kit-kat>cairo-univ');
  assert.deepEqual(towards(fork!), [['adly-mansour'], ['cairo-univ']]);

  const through = plan('adly-mansour', 'cairo-univ').find((t) => t.changes === 0);
  assert.equal(say(through), 'm3 adly-mansour>cairo-univ');
  assert.deepEqual(towards(through!), [['cairo-univ']]);
  assert.deepEqual(towards(plan('adly-mansour', 'attaba')[0]!), [['rod-farag-axis', 'cairo-univ']]);
});

test('known trips across systems', () => {
  // Without the BRT, which may be the faster way round, there is one way from Maadi to the LRT.
  const noBrt = { ...network, lines: { ...network.lines, brt: { ...network.lines.brt, patterns: [] } } };
  const [airport] = planTrip(buildGraph(noBrt, () => 1.2), 'maadi', 'lrt-airport');
  assert.equal(say(airport), 'm1 maadi>nasser, m3 nasser>adly-mansour, lrt adly-mansour>lrt-airport');
  const metro = hops('m1', 'maadi', 'nasser') + hops('m3', 'nasser', 'adly-mansour'), lrt = hops('lrt', 'adly-mansour', 'lrt-airport');
  assert.deepEqual(airport!.fare.parts, [
    { system: 'metro', stops: metro, egp: fareFor(network, 'metro', metro) }, { system: 'lrt', stops: lrt, egp: fareFor(network, 'lrt', lrt) },
  ]);

  for (const t of plan('marg', 'mre-justice')) {
    assert.match(say(t)!, /^m1 marg>.*mre [\w-]+>mre-justice$/);
    assert.deepEqual([t.fare.parts[0]!.system, t.fare.parts.at(-1)!.system], ['metro', 'monorail']);
  }
});

test('every pair of open stations: reachable, adds up, same both ways', () => {
  const open = Object.keys(network.stations).filter((s) => !network.stations[s]!.building);
  const cpu = process.cpuUsage();
  const all = new Map(open.flatMap((a) => open.filter((b) => b !== a).map((b) => [`${a} ${b}`, plan(a, b)] as const)));
  assert.ok(process.cpuUsage(cpu).user / 1e6 < 4, 'about 1 s of CPU on a laptop, 4 leaves room for a busy one');

  for (const [pair, trips] of all) {
    const [from, to] = pair.split(' ') as [string, string];
    const [first, second] = trips;
    assert.ok(first && trips.length < 3, pair);
    for (const t of trips) {
      let at = from, minutes = 0, stops = 0, ridden = false;
      const tickets: { system: SystemId; stops: number }[] = [];
      for (const l of t.legs) {
        const [start, end] = l.kind === 'ride' ? [l.stops[0], l.stops.at(-1)!] : [l.from, l.to];
        assert.equal(start, at, pair);
        at = end;
        minutes += l.minutes;
        if (l.kind === 'ride') {
          assert.deepEqual(l.path.filter((s) => !network.stations[s]!.building), l.stops, pair);
          const { system } = network.lines[l.line], ticket = tickets.at(-1);
          minutes += l.wait + (ridden ? changeAt(network, start!) : 0);
          stops += l.stops.length - 1;
          if (ridden && ticket?.system === system) ticket.stops += l.stops.length - 1;
          else tickets.push({ system, stops: l.stops.length - 1 });
        }
        ridden = l.kind === 'ride';
      }
      assert.deepEqual([at, minutes, stops], [to, t.minutes, t.stops], pair);
      assert.ok(Number.isInteger(t.minutes) && t.minutes > 0, pair);
      assert.deepEqual(t.fare.parts.map(({ system, stops }) => ({ system, stops })), tickets, pair);
      assert.ok(t.fare.parts.every((p) => network.fares[p.system].countsClosed || p.egp <= fareFor(network, p.system, p.stops)), pair);
      assert.equal(t.fare.total, t.fare.parts.reduce((sum, p) => sum + p.egp, 0), pair);
    }
    if (second) {
      assert.ok(second.minutes >= first.minutes && second.minutes <= first.minutes * 1.6 + 1.3, pair); // both are rounded;
      if ([first, second].every((t) => t.fare.parts.length === 1) && first.fare.parts[0]!.system === second.fare.parts[0]!.system)
        assert.equal(first.fare.total, second.fare.total, pair);
      assert.ok(second.changes < first.changes || second.fare.total <= first.fare.total - 5, pair);
    }
    const [back] = all.get(`${to} ${from}`)!;
    assert.deepEqual([first.minutes, first.changes, first.fare.total], [back!.minutes, back!.changes, back!.fare.total], pair);
  }
});
