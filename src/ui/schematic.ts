// The drawn diagram. One rule: every line, bank and border turns by 45° only, the angle of the eight-pointed star
// used for interchanges. Units are grid units, x to the east, y to the south, Al Shohadaa is 0,0.
import type { LineId, StationId } from '../data/types.ts';

/** A bend [x, y] or a pinned station [x, y, id]. Stations between two pins are spread evenly along the way. */
export type Way = ([number, number] | [number, number, StationId])[];
export type Side = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

export const ways: Record<LineId, Way[]> = {
  m1: [[
    [9.8, 24.4, 'helwan'], [0, 14.6], [0, 14.4, 'dar-salam'], [0, 11.9, 'zahraa'], [0, 7.6, 'malek-saleh'],
    [0, 4, 'sadat'], [0, 2, 'nasser'], [0, 0, 'shohadaa'], [9, -9], [9, -13.3, 'new-marg'],
  ]],
  m2: [[
    [-8.5, 14.8, 'mounib'], [-8.5, 11.3, 'sakiat-mekky'], [-8.5, 7.6, 'giza'], [-8.5, 5.2, 'cairo-univ'], [-7.3, 4], [-7.1, 4, 'bohooth'], [-5.5, 4, 'dokki'],
    [-3.3, 4, 'opera'], [0, 4, 'sadat'], [2, 2, 'attaba'], [0, 0, 'shohadaa'], [0, -8, 'shubra-kheima'],
  ]],
  m3: [
    [
      [18.5, -9.5, 'adly-mansour'], [11.95, -2.95, 'heliopolis'], [6.95, -2.95, 'stadium'], [2, 2, 'attaba'], [0, 2, 'nasser'],
      [-0.6, 2], [-1.6, 1, 'maspero'], [-2.6, 0], [-3.3, 0, 'safaa-hegazy'], [-6.5, 0, 'kit-kat'], [-6.5, -5], [-11, -9.5, 'rod-farag-axis'],
    ],
    [[-6.5, 0, 'kit-kat'], [-8.5, 2, 'wadi-nil'], [-8.5, 5.2, 'cairo-univ']],
  ],
  m4: [[
    [-20, 16, 'm4-hadayek-ashgar'], [-11.6, 7.6], [-8.5, 7.6, 'giza'], [-6.4, 7.6, 'm4-giza-square'], [-3.3, 7.6, 'm4-manial'],
    [0, 7.6, 'malek-saleh'], [2.2, 7.6, 'm4-fustat'],
  ]],
  lrt: [
    [[18.5, -9.5, 'adly-mansour'], [20, -11], [31.5, -11, 'lrt-badr'], [33, -9.5], [33, 0, 'arts-culture']],
    [[31.5, -11, 'lrt-badr'], [34.5, -14, 'lrt-knowledge']],
    [[34.5, -14, 'lrt-knowledge'], [38, -17.5, 'lrt-ramadan-center']],
    [[33, 0, 'arts-culture'], [33, 8.8, 'lrt-central']],
  ],
  mre: [
    [[19.5, 1.5, 'mre-tantawi'], [21.5, 1.5], [26.5, 6.5], [33, 0, 'arts-culture'], [36.5, -3.5, 'mre-justice']],
    [[7.9, -2, 'mre-stadium'], [11.4, 1.5], [19.5, 1.5, 'mre-tantawi']],
  ],
  mrw: [[[-24, 9.5, 'mrw-new-october'], [-14.5, 0], [-11.6, 0], [-9.6, 2], [-8.5, 2, 'wadi-nil']]],
  brt: [[
    [-1, -15, 'brt-alex-agri'], [9, -15, 'brt-marg'], [13, -15], [18.5, -9.5, 'adly-mansour'], [21, -7], [21, 0.1, 'brt-tantawi'],
    [21, 3.8, 'brt-golf'], [21, 5], [13, 13], [1.7, 13, 'brt-zahraa'], [-6.8, 13, 'brt-bahr-aazam'], [-10.5, 13], [-16, 18.5, 'brt-sun-capital'],
  ]],
};

/** Label side: per line stretch by default, then single stations. */
export const sides: [Side, StationId[]][] = [
  ['n', ['lrt-knowledge', 'mre-justice', 'opera', 'bohooth', 'safaa-hegazy', 'stadium', 'koleyet-banat', 'haroun', 'lrt-obour', 'lrt-shorouk', 'mre-7th', 'mre-jehan', 'brt-alex-agri', 'brt-shubra-banha', 'brt-mostorod', 'brt-marg', 'mrw-ring-road', 'mrw-maryoteya']],
  ['s', ['dokki', 'ahram', 'lrt-mostakbal', 'lrt-new-heliopolis', 'mre-azhar', 'mre-ahmed-ismail', 'mre-lotus', 'brt-ahmed-abdelrahim', 'brt-bahtim', 'brt-khosous', 'brt-autostrad', 'brt-algeria', 'brt-imamein', 'brt-zahraa', 'brt-bahr-aazam', 'brt-omraneya', 'm4-giza-square', 'm4-manial']],
  ['w', ['orabi', 'massara', 'rod-farag', 'st-teresa', 'khalafawy', 'mezallat', 'kolleyet-zeraa', 'shubra-kheima', 'sudan', 'imbaba', 'bohy']],
  ['ne', ['helwan', 'ain-helwan', 'capital-univ', 'wadi-hof', 'hadayek-helwan', 'maasara', 'tora-asmant', 'kozzika', 'tora-balad', 'sakanat-maadi', 'maadi', 'hadayek-maadi', 'brt-naguib', 'brt-zakah', 'brt-orabi', 'brt-salam', 'brt-suez', 'mre-hesham-barakat', 'mrw-bashteel']],
  ['nw', ['shohadaa', 'kit-kat', 'lrt-badr', 'm4-hadayek-ashgar', 'm4-hadayek-ahram', 'm4-nasr', 'm4-gem', 'm4-remaya', 'm4-pyramids', 'm4-maryoteya', 'm4-arish', 'm4-matbaa', 'm4-talbeya', 'm4-madkour', 'm4-mesaha',
    'mrw-new-october', 'mrw-industrial', 'mrw-sadat', 'mrw-city-authority', 'mrw-engineers', 'mrw-nile-univ', 'mrw-hyper-one', 'mrw-desert-road', 'mrw-mansoureya']],
  ['sw', ['mre-tantawi', 'nasser', 'maspero', 'qawmeya', 'ring-road', 'rod-farag-axis', 'mre-one-ninety', 'mre-air-force', 'mre-narges', 'mre-investors']],
  ['se', ['sadat', 'naguib', 'ghamra', 'demerdash', 'manshiet-sadr', 'kobri-qobba', 'hammamat-qobba', 'saray-qobba', 'hadayek-zaitoun', 'helmeyet-zaitoun', 'matareya',
    'bab-shaariya', 'geish', 'abdou-pasha', 'abbassiya', 'fair-zone', 'heliopolis', 'alf-maskan', 'shams-club', 'nozha', 'hesham-barakat', 'qobaa', 'omar-khattab', 'haykestep',
    'lrt-industrial', 'lrt-west-ramadan', 'lrt-ramadan', 'lrt-ramadan-center', 'arts-culture', 'mre-golden', 'mre-beit-watan', 'mre-fattah', 'mre-r1', 'mre-r2', 'mre-cbd', 'mre-gov', 'mre-masr-mosque',
    'brt-sokhna', 'brt-maadi', 'brt-zahraa-maadi', 'brt-mokattam', 'brt-talbeya', 'brt-maryoteya', 'brt-mansoureya', 'brt-sun-capital']],
];

/** Nile centre line from south to north: x, y, half width. First the river with its Damietta branch, then the Rosetta branch. */
export const nile: [number, number, number][][] = [
  [
    [10.2, 29.5, 0.8], [-3.3, 16, 0.8], [-3.3, 13.9, 0.8], [-3.3, 13.5, 1.2], [-3.3, 11.4, 1.2], [-3.3, 11, 0.8], [-3.3, 9.8, 0.8], [-3.3, 9.1, 1.5],
    [-3.3, -1.1, 1.5], [-3.3, -1.8, 0.8], [-3.3, -3.9, 0.8], [-4.8, -5.4, 0.8], [-4.8, -6.5, 0.8], [-4.8, -7.2, 1.5], [-4.8, -10.8, 1.5], [-4.8, -11.5, 0.8], [-4.8, -16.6, 0.8], [-4.3, -17.1, 0.55], [2.2, -23.6, 0.55], [2.2, -30, 0.55],
  ],
  [[-4.6, -16.2, 0.55], [-13, -24.6, 0.55], [-13, -30, 0.55]],
];
/** Where the banks of the two branches meet: between them, and on the left bank. */
export const forks: [[number, number], [number, number]] = [[-4.9, -17.28], [-5.6, -16.42]];
export const riverName: [number, number] = [3.4, 22.7];
/** Islands as [x0, y0, x1, y1, corner cut], keyed by the English name in geo.json. */
export const islands: Record<string, [number, number, number, number, number]> = {
  gezira: [-4.1, -0.7, -2.5, 5.2, 0.55],
  roda: [-4.05, 6.6, -2.55, 8.9, 0.5],
  dahab: [-3.85, 11.7, -2.75, 13.4, 0.35],
  warraq: [-5.55, -10.5, -4.05, -7.5, 0.5],
};
export const ringRoad: [number, number][] = [[-6.5, -15], [13, -15], [21, -7], [21, 5], [13, 13], [-10.5, 13], [-14.5, 9], [-14.5, -7]];
export const landmarks: Record<string, [number, number]> = {
  pyramids: [-15.5, 13.6], tower: [-3.3, 2.4], citadel: [3.4, 5.4], airport: [14.4, -10.4], gem: [-18, 11.6], azhar: [4.2, 2.9], iconic: [31.4, -3.4], mokattam: [7.5, 7.2],
};
