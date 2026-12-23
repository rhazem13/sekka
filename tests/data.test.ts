// The network file is consistent with itself.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { network } from '../src/data/network.ts';

const { stations, lines, walks, fares, changeMinutes } = network;
const patterns = Object.entries(lines).flatMap(([line, l]) => l.patterns.map((p) => ({ line, ...p })));

test('every station is on a pattern, every open station on an open one', () => {
  const on = (list: typeof patterns) => new Set(list.flatMap((p) => p.stations));
  const any = on(patterns), open = on(patterns.filter((p) => p.status === 'open'));
  assert.deepEqual(Object.keys(stations).filter((s) => !any.has(s)), [], 'on no pattern');
  assert.deepEqual(Object.keys(stations).filter((s) => !stations[s]!.building && !open.has(s)), [], 'open, but on no open pattern');
});

test('patterns: known stations, no repeats, open ends', () => {
  for (const { line, stations: ids, status } of patterns) {
    assert.deepEqual(ids.filter((s) => !stations[s]), [], `${line}: unknown station`);
    assert.equal(new Set(ids).size, ids.length, `${line}: repeated station`);
    if (status === 'open') assert.ok([ids[0]!, ids.at(-1)!].every((s) => !stations[s]!.building), `${line}: ends at a closed station`);
  }
});

test('numbers the planner relies on', () => {
  for (const [id, l] of Object.entries(lines)) assert.ok(l.speedKmh > 0 && l.headway.offPeak > 0 && l.headway.peak > 0, id);
  for (const w of walks) assert.ok(stations[w.a] && stations[w.b] && w.minutes > 0 && w.meters > 0, `${w.a} ${w.b}`);
  assert.ok(changeMinutes.default! > 0);
  for (const [s, m] of Object.entries(changeMinutes)) assert.ok((s === 'default' || stations[s]) && Number.isInteger(m), s);
  for (const [system, { tiers }] of Object.entries(fares)) {
    tiers.slice(1).forEach((t, i) => assert.ok(t.upTo > tiers[i]!.upTo && t.egp > tiers[i]!.egp, `${system}: tiers must rise`));
  }
});
