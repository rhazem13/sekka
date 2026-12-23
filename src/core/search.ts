import type { Geo, Network, StationId } from '../data/types.ts';
import { metres } from './geo.ts';

/** One letter per sound, so the usual ways to spell an Arabic name in Latin letters come out the same. */
const SOUNDS: [RegExp, string][] = [
  [/x/g, 'ks'], [/kh/g, 'x'], [/[sc]h/g, '$'], [/th/g, 's'], [/gh|j/g, 'g'], [/[qc]/g, 'k'], [/p/g, 'b'], [/v/g, 'f'],
  [/gu(?=[ei])/g, 'g'], // naguib, nagib
  [/a?[eiy]+/g, 'i'], // zeinab, zainab, zaynab, zenab
  [/a[uw](?![aeiou])|[ou]+/g, 'o'], // mansour, mansur, mansoor
  [/([aio])h$/, '$1'], // gizah
  [/(\D)\1+/g, '$1'],
];
/** Arabizi. 3 (ain) is mostly left out of the usual spellings, and so is a final 2 (hamza). */
const ARABIZI: [RegExp, string][] = [[/3|2$/g, ''], [/2/g, 'q'], [/5/g, 'kh'], [/7/g, 'h']];

/** Lower case, one form per Arabic letter, no accents, tashkeel, tatweel or hamza, Latin digits, single spaces. */
const plain = (text: string) => text.normalize('NFKD').toLowerCase() // splits a hamza seat into letter + mark
  .replace(/[\p{M}\u0640\u0621'`’‘ʼʿʾ]/gu, '')
  .replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 15))
  .replace(/ٱ/g, 'ا').replace(/ة/g, 'ه').replace(/[ىی]/g, 'ي').replace(/ک/g, 'ك')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function fold(word: string): string {
  if (!/[a-z]/.test(word)) return word.replace(/^و?ال(?=..)/, '');
  if (/^\d+(st|nd|rd|th)$|^[a-z]\d+$/.test(word)) return word; // 10th, R2
  for (const [from, to] of ARABIZI) word = word.replace(from, to);
  word = word.replace(/^[ea]l(?=...|$)/, '');
  for (const [from, to] of SOUNDS) word = word.replace(from, to);
  return word;
}

/** The form in which different spellings of one name are equal. For comparing, not for showing. */
export function normalize(text: string): string {
  return plain(text).split(' ').map(fold).filter(Boolean).join(' ');
}

/** Close spelling first, then the forgiving one. */
const forms = (text: string) => [plain(text), normalize(text)];

export type SearchIndex = {
  id: StationId;
  building: boolean;
  keys: { forms: string[]; via?: 'old' | 'alias' }[];
}[];

export function buildIndex(network: Network): SearchIndex {
  return Object.entries(network.stations).map(([id, s]) => ({
    id,
    building: !!s.building,
    keys: [
      ...[s.ar, s.en].map((t) => ({ forms: forms(t) })),
      ...(s.old ? [s.old.ar, s.old.en] : []).map((t) => ({ forms: forms(t), via: 'old' as const })),
      ...(s.alias ?? []).map((t) => ({ forms: forms(t), via: 'alias' as const })),
    ],
  }));
}

/**
 * Typing errors (a swap of two neighbours is one) between q and the closest prefix of k, and q and all of k.
 * Gives up above `most`.
 */
function typos(q: string, k: string, most: number): [prefix: number, whole: number] {
  let before: number[] = [];
  let row = [0];
  for (let j = 1; j <= k.length; j++) row.push(j);
  for (let i = 1; i <= q.length; i++) {
    const next = [i];
    for (let j = 1; j <= k.length; j++) {
      let d = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (q[i - 1] === k[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && q[i - 1] === k[j - 2] && q[i - 2] === k[j - 1]) d = Math.min(d, before[j - 2]! + 1);
      next.push(d);
    }
    if (Math.min(...next) > most) return [Infinity, Infinity];
    before = row;
    row = next;
  }
  return [Math.min(...row), row[k.length]!];
}

const tight = (text: string) => text.split(' ').join('');
const isLatin = (text: string) => /[a-z]/.test(text);

/** 0 = no match, up to GUESS = only close. Steps of 10, so the small deductions in search() never reorder them. */
const GUESS = 55;
function rate(q: string, k: string, folded: boolean): number {
  if (!q || !k) return 0;
  const query = tight(q);
  if (query === tight(k)) return 100; // "kitkat"
  if (k.startsWith(q)) return 90;
  if (k.includes(` ${q}`)) return 80;
  if (!folded && q.length > 2 && k.includes(q)) return 70; // folded, "opra" would sit inside "shubra"
  if (k.length > 2 && ` ${q} `.includes(` ${k} `)) return 60; // "helwan station"
  const most = query.length < 4 ? 0 : query.length < 6 ? 1 : 2;
  if (!most || isLatin(q) !== isLatin(k)) return 0;
  let best = 0;
  const words = k.split(' ');
  for (let i = 0; i < words.length; i++) {
    const [prefix, whole] = typos(query, words.slice(i).join('').slice(0, query.length + most + 1), most);
    if (prefix <= most) best = Math.max(best, GUESS - 5 - 10 * prefix);
    if (whole <= most) best = Math.max(best, GUESS - 10 * whole);
  }
  return best;
}

export interface Hit { id: StationId; score: number; via?: 'old' | 'alias' }

/** Best first. Equal scores: open stations first, then the shorter name, then the order of the data. */
export function search(index: SearchIndex, query: string, limit = 8): Hit[] {
  const wanted = forms(query);
  const hits: (Hit & { building: boolean; length: number })[] = [];
  for (const { id, building, keys } of index) {
    let best: (typeof hits)[number] | undefined;
    for (const { forms, via } of keys) {
      forms.forEach((key, i) => {
        const found = rate(wanted[i]!, key, i > 0);
        const score = found && found - i - (via ? 2 : 0);
        if (score > (best?.score ?? 0)) best = { id, score, ...(via && { via }), building, length: key.length };
      });
    }
    if (best) hits.push(best);
  }
  // With a clear match on an open station, guesses are noise.
  const clear = hits.some((h) => h.score > 75 && !h.building);
  return hits
    .filter((h) => !clear || h.score > GUESS)
    .sort((a, b) => b.score - a.score || +a.building - +b.building || a.length - b.length)
    .slice(0, limit)
    .map(({ building, length, ...hit }) => hit);
}

/** Closest open stations, straight line. */
export function nearest(geo: Geo, network: Network, lonLat: [number, number], count = 3): { id: StationId; metres: number }[] {
  return Object.entries(geo.stations)
    .filter(([id]) => network.stations[id] && !network.stations[id].building)
    .map(([id, at]) => ({ id, metres: metres(at, lonLat) }))
    .sort((a, b) => a.metres - b.metres)
    .slice(0, count);
}
