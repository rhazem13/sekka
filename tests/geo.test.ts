import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { metres, trackKm } from '../src/core/geo.ts';
import { buildGraph, planTrip } from '../src/core/route.ts';
import { nearest } from '../src/core/search.ts';
import { network } from '../src/data/network.ts';
import type { Geo } from '../src/data/types.ts';

const near = (got: number | null, want: number, by: number) => assert.ok(got !== null && Math.abs(got - want) < by, `${got}, expected ${want}`);

test('distances, track length either way, nearest open stations', () => {
  near(metres([31, 30], [31, 31]), 111195, 1); // one degree of latitude
  near(metres([31, 30], [32, 30]), 96297, 5); // one of longitude, at Cairo
  const geo = {
    stations: { helwan: [31, 30], maadi: [31, 30.1], sadat: [31, 30.05], 'm4-gem': [31, 30.001], gone: [31, 30] },
    tracks: { 'helwan|sadat': [[31, 30], [31, 30.02], [31, 30.05]] },
  } as unknown as Geo;
  near(trackKm(geo, 'helwan', 'sadat'), 5.56, 0.01);
  assert.equal(trackKm(geo, 'sadat', 'helwan'), trackKm(geo, 'helwan', 'sadat'));
  assert.equal(trackKm(geo, 'helwan', 'maadi'), null);
  const open = { ...network, stations: { ...network.stations, 'm4-gem': { ar: '', en: '', building: true as const } } };
  assert.deepEqual(nearest(geo, open, [31, 30.001], 2).map((s) => s.id), ['helwan', 'sadat']);
});

const file = new URL('../src/data/geo.json', import.meta.url);
test('real geometry: complete, and gives sane trips', { skip: !existsSync(file) && 'no geo.json yet' }, () => {
  const geo = JSON.parse(readFileSync(file, 'utf8')) as Geo;
  assert.deepEqual(Object.keys(network.stations).filter((s) => !geo.stations[s]), [], 'stations without a place');
  const kms = Object.entries(network.lines).flatMap(([line, l]) => l.patterns.flatMap((p) =>
    p.stations.slice(1).map((s, i) => ({ hop: `${line} ${p.stations[i]}|${s}`, open: p.status === 'open', km: trackKm(geo, p.stations[i]!, s) }))));
  assert.deepEqual(kms.filter((k) => k.km === null).map((k) => k.hop), [], 'neighbours without a track');
  assert.deepEqual(kms.filter((k) => k.open && (k.km! < 0.3 || k.km! > 25)), [], 'odd distances');

  const graph = buildGraph(network, (a, b) => trackKm(geo, a, b)!);
  const open = Object.keys(network.stations).filter((s) => !network.stations[s]!.building);
  for (const a of open) for (const b of open) {
    if (a >= b) continue;
    const [there] = planTrip(graph, a, b), [back] = planTrip(graph, b, a);
    assert.ok(there && there.minutes < 300 && there.legs.every((l) => l.minutes > 0), `${a} ${b}`);
    assert.deepEqual([there.minutes, there.fare.total], [back!.minutes, back!.fare.total], `${a} ${b}`);
  }
});
