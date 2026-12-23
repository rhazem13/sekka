import type { Geo, StationId } from '../data/types.ts';

type LonLat = readonly [number, number];
const RAD = Math.PI / 180;

/** Great-circle distance. */
export function metres(a: LonLat, b: LonLat): number {
  const h = Math.sin((b[1] - a[1]) * RAD / 2) ** 2
    + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin((b[0] - a[0]) * RAD / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.sqrt(h));
}

/** Length of the track between two neighbours, null when the shape is missing. */
export function trackKm(geo: Geo, a: StationId, b: StationId): number | null {
  const track = geo.tracks[`${a}|${b}`] ?? geo.tracks[`${b}|${a}`];
  return track ? track.reduce((sum, p, i) => i ? sum + metres(track[i - 1]!, p) : 0, 0) / 1000 : null;
}
