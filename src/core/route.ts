// Trip planning and fares.
//
// How a trip's minutes add up, all whole numbers:
//   trip.minutes = sum of leg.minutes + sum of ride.wait + changeAt() at every ride that directly follows a ride.
// The change minutes (walking between platforms) are in no leg: show changeAt(network, ride.stops[0]) between
// two consecutive rides. Around a walk there is nothing to add, the walk is the change.
import type { Foot, Line, LineId, Network, Ride, StationId, SystemId, Trip } from '../data/types.ts';

type Leg = Ride | Foot;

const lastStop = (leg: Leg) => leg.kind === 'ride' ? leg.stops.at(-1)! : leg.to;

export interface Graph {
  network: Network;
  /** Every ride on one train and every walk, by first then last station. Minutes unrounded. */
  legs: Map<StationId, Map<StationId, Leg[]>>;
  /** Of those, by first station, the ones that end where changing can make sense. */
  exits: Map<StationId, Leg[]>;
  /** Stations between two gates of one system by the shortest way. The gates only see where you enter and leave. */
  apart: (system: SystemId, from: StationId, to: StationId) => number;
}

/** Minutes to change platform inside a station. */
export function changeAt(network: Network, station: StationId): number {
  return Math.round(network.changeMinutes[station] ?? network.changeMinutes.default ?? 0);
}

/** First and last train for a ride or a station: the far end of a line can close earlier than the rest. */
export function hoursFor({ hours, patterns }: Line, stops: readonly StationId[]): { first: string; last: string } {
  const { far } = hours;
  const past = far && patterns.some(({ stations }) => stations.includes(far.beyond) && stops.some((s) => stations.indexOf(s) > stations.indexOf(far.beyond)));
  return past ? { first: hours.first, last: far.last } : hours;
}

/** Whether a line runs at a time of day in minutes; the last train may leave after midnight ("00:30" or "24:30"). */
export function runsAt({ first, last }: { first: string; last: string }, minute: number): boolean {
  const [start, end] = [first, last].map((t) => { const [h, m] = t.split(':').map(Number); return h! * 60 + m!; }) as [number, number];
  const until = end < start ? end + 1440 : end;
  return [minute % 1440, minute % 1440 + 1440].some((m) => m >= start && m <= until);
}

/** Price of one ticket; `stops` = stations between the two gates by the shortest way, boarding station not counted. */
export function fareFor(network: Network, system: SystemId, stops: number): number {
  const { tiers, countsBoarding } = network.fares[system];
  const count = stops + (countsBoarding ? 1 : 0);
  return (tiers.find((t) => count <= t.upTo) ?? tiers.at(-1)!).egp;
}

/** Multiples of 2^-20 min add up exactly in any order, so equal routes really tie, and A to B equals B to A. */
const exact = (minutes: number) => Math.round(minutes * 2 ** 20) / 2 ** 20;

/** `km` = track length between two neighbours of a pattern. */
export function buildGraph(network: Network, km: (a: StationId, b: StationId) => number): Graph {
  const legs: Graph['legs'] = new Map();
  const add = (from: StationId, leg: Leg) => {
    const row = legs.get(from) ?? new Map<StationId, Leg[]>(), to = lastStop(leg);
    legs.set(from, row.set(to, [...row.get(to) ?? [], leg]));
  };
  const isOpen = (id: StationId) => !network.stations[id]!.building;
  // A station is a hub when its neighbours are not the same on everything that calls there:
  // several lines, or patterns of one line that part (or meet end to end) there.
  const hubs = new Set<StationId>();
  const sides = new Map<StationId, string>();

  for (const [id, line] of Object.entries(network.lines) as [LineId, Network['lines'][LineId]][]) {
    const rides = new Map<string, { ride: Ride; patterns: number }>();
    for (const pattern of line.patterns.filter((p) => p.status === 'open')) {
      const calls = pattern.stations.filter(isOpen);
      calls.forEach((s, i) => {
        const side = [id, ...[calls[i - 1] ?? '', calls[i + 1] ?? ''].sort()].join();
        if ((sides.get(s) ?? side) !== side) hubs.add(s);
        sides.set(s, side);
      });
      for (const all of [pattern.stations, [...pattern.stations].reverse()]) {
        const terminus = all.filter(isOpen).at(-1)!;
        for (let i = 0; i < all.length; i++) {
          if (!isOpen(all[i]!)) continue;
          let minutes = 0;
          for (let j = i + 1; j < all.length; j++) {
            minutes += exact(km(all[j - 1]!, all[j]!) / line.speedKmh * 60);
            if (!isOpen(all[j]!)) continue;
            const known = rides.get(`${all[i]}|${all[j]}`);
            if (known) { // patterns only ever share a trunk, so the path is the same
              known.patterns++;
              if (!known.ride.towards.includes(terminus)) known.ride.towards.push(terminus);
              continue;
            }
            const path = all.slice(i, j + 1);
            rides.set(`${all[i]}|${all[j]}`, { patterns: 1, ride: {
              kind: 'ride', line: id, stops: path.filter(isOpen), path, towards: [terminus], minutes, wait: 0,
            } });
          }
        }
      }
    }
    // The published headway is the one on the trunk, where most patterns run together.
    const trunk = Math.max(...[...rides.values()].map((r) => r.patterns));
    for (const { ride, patterns } of rides.values()) {
      ride.wait = exact(line.headway.offPeak * trunk / patterns / 2);
      add(ride.stops[0]!, ride);
    }
  }

  for (const { a, b, meters, minutes } of network.walks) {
    if (!sides.has(a) || !sides.has(b)) continue;
    for (const [from, to] of [[a, b], [b, a]] as const) {
      add(from, { kind: 'walk', from, to, meters, minutes: exact(minutes) });
      hubs.add(from);
    }
  }
  const exits = new Map([...legs].map(([from, row]) => [from, [...row.values()].flat().filter((l) => hubs.has(lastStop(l)))]));
  return { network, legs, exits, apart: counter(network, legs) };
}

function counter(network: Network, legs: Graph['legs']): Graph['apart'] {
  const known = new Map<string, Map<StationId, number>>();
  return (system, from, to) => {
    const key = `${system}|${from}`;
    let far = known.get(key);
    if (!far) {
      known.set(key, far = new Map([[from, 0]]));
      for (const [at, n] of far) { // grows while we walk it, nearest first (countsClosed is only right on a line without loops)
        for (const leg of [...legs.get(at)!.values()].flat()) {
          if (leg.kind === 'ride' && leg.stops.length === 2 && network.lines[leg.line].system === system
            && !far.has(leg.stops[1]!)) far.set(leg.stops[1]!, n + (network.fares[system].countsClosed ? leg.path.length - 1 : 1));
        }
      }
    }
    return far.get(to)!;
  };
}

/** A partial trip. */
interface Label {
  at: StationId;
  prev: Label | null;
  leg: Leg | null;
  minutes: number;
  changes: number;
  stops: number;
  /** The ticket in hand: its system (null when none) and the gate where it was used. */
  system: SystemId | null;
  gate: StationId | null;
  /** Tickets already used up, and the same plus the ticket in hand. */
  paid: number;
  fare: number;
  beaten: boolean;
}

/** No way to finish trip b can beat finishing a the same way. */
const beats = (a: Label, b: Label) => a.minutes <= b.minutes && a.changes <= b.changes
  && (a.minutes < b.minutes || a.stops <= b.stops)
  && (a.fare <= b.paid || (a.system === b.system && a.gate === b.gate && a.paid <= b.paid));

/** First of the list by the given keys, smallest first. */
const least = (labels: Label[], keys: (l: Label) => number[]) => [...labels].sort((a, b) => {
  const x = keys(a), y = keys(b);
  return x.map((v, i) => v - y[i]!).find((d) => d !== 0) ?? 0;
})[0];

const SLOWER = 1.6; // the other trip may take this many times the fastest
const CHEAPER = 5; // EGP

/**
 * Fastest trip first; then at most one other: the one with the fewest changes when that is fewer, else a
 * clearly cheaper one. Empty when from = to or a station is not open. The arrays in a leg belong to the graph:
 * copy before changing them.
 */
export function planTrip(graph: Graph, from: StationId, to: StationId): Trip[] {
  const { network, legs } = graph;
  if (from === to || !legs.has(from) || !legs.has(to)) return [];
  const start: Label = {
    at: from, prev: null, leg: null, minutes: 0, changes: 0, stops: 0,
    system: null, gate: null, paid: 0, fare: 0, beaten: false,
  };
  const kept = new Map<StationId, Label[]>([[from, [start]], [to, []]]);
  const done = () => kept.get(to)!;
  let limit = Infinity;

  const queue = [start];
  for (const label of queue) { // grows while we walk it
    if (label.beaten) continue;
    const last = label.leg;
    for (const leg of [...legs.get(label.at)!.get(to) ?? [], ...graph.exits.get(label.at)!]) {
      const at = lastStop(leg);
      let { minutes, changes, stops, system, gate, paid, fare } = label;
      minutes += leg.minutes;
      if (leg.kind === 'walk') changes++;
      else {
        minutes += leg.wait;
        if (last?.kind === 'ride') {
          // Never split what one train does.
          if (last.line === leg.line
            && legs.get(last.stops[0]!)!.get(at)?.some((l) => l.kind === 'ride' && l.line === leg.line)) continue;
          minutes += changeAt(network, label.at);
          changes++;
        }
      }
      if (minutes > limit) continue;

      if (leg.kind === 'ride') {
        const own = network.lines[leg.line].system;
        if (own !== system) { system = own; gate = label.at; paid = fare; }
        stops += leg.stops.length - 1;
        fare = paid + fareFor(network, own, graph.apart(own, gate!, at));
      }
      if (leg.kind === 'walk' || at === to) { system = null; gate = null; paid = fare; }

      const next: Label = { at, prev: label, leg, minutes, changes, stops, system, gate, paid, fare, beaten: false };
      const rivals = kept.get(at) ?? [];
      if (rivals.some((r) => beats(r, next))) continue;
      for (const r of rivals) r.beaten = beats(next, r);
      kept.set(at, [...rivals.filter((r) => !r.beaten), next]);
      if (at === to) limit = Math.min(limit, minutes * SLOWER);
      else queue.push(next);
    }
  }

  // Under a minute apart is no difference a rider sees: then fewer changes wins.
  const fastest = least(done(), (l) => [Math.round(l.minutes), l.changes, l.minutes, l.stops, l.fare]);
  if (!fastest) return [];
  const others = done().filter((l) => l.minutes <= fastest.minutes * SLOWER);
  const easiest = least(others, (l) => [l.changes, l.minutes, l.stops, l.fare])!;
  const second = easiest.changes < fastest.changes ? easiest : least(
    others.filter((l) => l.fare <= fastest.fare - CHEAPER),
    (l) => [l.fare, l.minutes, l.changes, l.stops],
  );
  return (second ? [fastest, second] : [fastest]).map((l) => toTrip(graph, l));
}

function toTrip({ network, apart }: Graph, end: Label): Trip {
  const legs: Leg[] = [];
  const parts: Trip['fare']['parts'] = [];
  const gates: StationId[] = [];
  // Rounds the running clock, not each part, so the parts add up to the rounded total (one part can be off by one).
  let clock = 0, shown = 0;
  const tick = (minutes: number) => {
    clock += minutes;
    const whole = Math.round(clock) - shown;
    shown += whole;
    return whole;
  };

  const taken: Leg[] = [];
  for (let l: Label | null = end; l?.leg; l = l.prev) taken.unshift(l.leg);
  taken.forEach((leg, i) => {
    if (leg.kind === 'walk') return legs.push({ ...leg, minutes: tick(leg.minutes) });
    const system = network.lines[leg.line].system, stops = leg.stops.length - 1, direct = taken[i - 1]?.kind === 'ride';
    if (direct) tick(changeAt(network, leg.stops[0]!));
    legs.push({ ...leg, wait: tick(leg.wait), minutes: tick(leg.minutes) });
    const ticket = parts.at(-1);
    if (direct && ticket?.system === system) ticket.stops += stops;
    else gates.push(leg.stops[0]!) && parts.push({ system, stops, egp: 0 });
    parts.at(-1)!.egp = fareFor(network, system, apart(system, gates.at(-1)!, lastStop(leg)));
  });
  return {
    legs, changes: end.changes, stops: end.stops, minutes: Math.round(end.minutes), fare: { total: end.fare, parts },
  };
}
