// Shared contract. Everything else in the app reads these shapes.

export type StationId = string;
export type SystemId = 'metro' | 'lrt' | 'monorail' | 'brt';
export type LineId = 'm1' | 'm2' | 'm3' | 'm4' | 'lrt' | 'mre' | 'mrw' | 'brt';
export interface Bi { ar: string; en: string }

/** Where a group of facts comes from. `confirmed: false` = could not be cross-checked; say why in `note`.
 * `title` is what readers see in the sources list, e.g. "أسعار تذاكر المترو" / "Metro fares". */
export interface Source { title: Bi; urls: string[]; checked: string; confirmed: boolean; note?: string }

export interface Station extends Bi {
  /** Former or popular name people still search for. */
  old?: Bi;
  /** Extra spellings, both languages, only ones that normalising can't produce. */
  alias?: string[];
  /** Not open to passengers yet. */
  building?: true;
  /** Real places within walking distance, most useful first, max 4. */
  near?: Bi[];
  /** Only when a source supports it. */
  access?: { step_free: boolean; note: Bi; url: string };
}

/**
 * One train service, terminus to terminus, both directions. Two patterns of a line may share a trunk.
 * Stations flagged `building` inside an open pattern are passed without stopping.
 */
export interface Pattern { stations: StationId[]; status: 'open' | 'building' }

export interface Line extends Bi {
  system: SystemId;
  /** Official line colour. */
  color: string;
  /** Average speed including stops, km/h, worked out from a published end-to-end time. */
  speedKmh: number;
  /** Minutes between trains. */
  headway: { peak: number; offPeak: number };
  /** "HH:MM", 24h; last may be past midnight ("01:00"). */
  hours: { first: string; last: string; note?: Bi; /** The last train that goes past this station, when it is earlier. */ far?: { beyond: StationId; last: string } };
  patterns: Pattern[];
}

/** Ticket price by number of stations, one ticket per system. Metro changes are free inside one ticket. */
export interface Fare {
  tiers: { upTo: number; egp: number }[];
  /** true when the published station count includes the station you board at. */
  countsBoarding: boolean;
  /** true when stations that are not open yet, passed without stopping, count too. */
  countsClosed?: boolean;
  /** Something every passenger should know about the price, shown under the ticket. */
  note?: Bi;
}

/** Two stations of different lines you walk between. */
export interface Walk { a: StationId; b: StationId; meters: number; minutes: number; official: boolean }

export interface Network {
  checked: string;
  stations: Record<StationId, Station>;
  lines: Record<LineId, Line>;
  walks: Walk[];
  fares: Record<SystemId, Fare>;
  /** Minutes to change platform inside one station, by station; `default` otherwise. */
  changeMinutes: Record<string, number>;
  sources: Record<string, Source>;
}

/** src/data/geo.json: geometry only, lon/lat with 5 decimals. */
export interface Geo {
  source: string; licence: string; checked: string;
  stations: Record<StationId, [number, number]>;
  /** Track shape for each neighbouring pair, key "a|b" in pattern order, first and last point are the stations. */
  tracks: Record<string, [number, number][]>;
  /** Closed rings of the Nile water surface inside the map frame. */
  nile: [number, number][][];
  /** Closed rings of the islands. */
  islands: { name: Bi; ring: [number, number][] }[];
  /** Closed ring: the whole ring road as a loop, western arc included. Drawn as "inside the ring road". */
  ringRoad: [number, number][];
  /** Orientation points drawn as small signs. */
  landmarks: { id: string; name: Bi; at: [number, number] }[];
}

// ---- results of src/core/route.ts ----

export interface Ride {
  kind: 'ride'; line: LineId;
  /** Stations the train stops at, both ends included. */
  stops: StationId[];
  /** Same, plus stations passed without stopping: what the map lights up. */
  path: StationId[];
  /** Termini of every open pattern that serves this ride: "اتجاه X" or "اتجاه X أو Y". */
  towards: StationId[];
  minutes: number;
  /** Average wait before boarding. */
  wait: number;
}
export interface Foot { kind: 'walk'; from: StationId; to: StationId; meters: number; minutes: number }
export interface Trip {
  legs: (Ride | Foot)[];
  changes: number;
  /** Number of stations travelled (boarding station not counted). */
  stops: number;
  /** Total estimate, waits and changes included. */
  minutes: number;
  fare: { total: number; parts: { system: SystemId; stops: number; egp: number }[] };
}
