import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildIndex, normalize, search } from '../src/core/search.ts';
import { network } from '../src/data/network.ts';

const index = buildIndex(network);
const ids = (query: string) => search(index, query).map((h) => h.id);

test('finds what people type', () => {
  const typed: Record<string, string> = {
    'helwan': 'helwan', '7elwan': 'helwan', 'حلوأن': 'helwan', 'hewlan': 'helwan', 'helwan station': 'helwan', 'محطة حلوان': 'helwan',
    'الشهدا': 'shohadaa', 'shohada2': 'shohadaa', 'el shuhada': 'shohadaa',
    'السيده زينب': 'sayeda-zeinab', 'sayyeda zainab': 'sayeda-zeinab', 'sayida zaynab': 'sayeda-zeinab',
    'عدلى منصور': 'adly-mansour', 'adli mansur': 'adly-mansour', '3adly mansoor': 'adly-mansour',
    'gamal abdel nasser': 'nasser', 'جمال عبدالناصر': 'nasser', 'naser': 'nasser',
    'm3adi': 'maadi', 'maady': 'maadi', 'المعادى': 'maadi', 'elmarg': 'marg', 'almarg': 'marg', 'مرج': 'marg',
    'المرج الجديده': 'new-marg', 'geeza': 'giza', 'gizah': 'giza', 'الجيزه': 'giza', 'doqi': 'dokki', 'الدقى': 'dokki',
    'kitkat': 'kit-kat', 'الكيتكات': 'kit-kat', 'embaba': 'imbaba', 'امبابه': 'imbaba', 'opra': 'opera', 'اوبرا': 'opera',
    'shobra el khaima': 'shubra-kheima', 'شبرا الخيمه': 'shubra-kheima', '3abbasia': 'abbassiya', 'عباسيه': 'abbassiya',
    '5alafawi': 'khalafawy', 'mar gerges': 'mar-girgis', 'مارجرجس': 'mar-girgis', 'el behoos': 'bohooth', 'nagib': 'naguib',
    'cairo uni': 'cairo-univ', 'جامعه القاهره': 'cairo-univ', 'bolak': 'bulaq-dakrour', '3ein shams': 'ain-shams', 'غمره': 'ghamra',
    'kobry el 2obba': 'kobri-qobba', 'السَّادات': 'sadat', 'صفا حجازى': 'safaa-hegazy', 'العـتبة': 'attaba', 'R2': 'mre-r2',
  };
  const wrong = Object.entries(typed).map(([q, id]) => [q, id, ids(q)[0]]).filter(([, want, got]) => want !== got);
  assert.deepEqual(wrong, []);
});

test('the data has the old names people still use', () => {
  for (const q of ['رمسيس', 'ramses']) assert.equal(ids(q)[0], 'shohadaa', `${q}: needs an old or alias entry in network.ts`);
});

test('finds a name while it is being typed', () => {
  for (const q of ['he', 'hel', 'helw', 'حل', 'حلو', 'الحل']) assert.ok(ids(q).includes('helwan'), q);
  assert.ok(ids('zein').includes('sayeda-zeinab') && ids('sayda ze').includes('sayeda-zeinab') && ids('شمس').includes('ain-shams'));
});

test('one name on several systems: all come back, open ones first', () => {
  assert.deepEqual(ids('المرج').slice(0, 2).sort(), ['brt-marg', 'marg']);
  assert.deepEqual(ids('maadi').slice(0, 2).sort(), ['brt-maadi', 'maadi']);
  const same = search(index, 'المريوطية').filter((h) => network.stations[h.id]!.ar === 'المريوطية');
  assert.ok(same.length > 1 && new Set(same.map((h) => h.score)).size === 1);
  const closed = same.map((h) => !!network.stations[h.id]!.building);
  assert.deepEqual(closed, [...closed].sort());
});

test('says when an old name or an extra spelling matched; nothing for nothing', () => {
  const [hit] = search(buildIndex({ ...network, stations: { s: { ar: 'س', en: 'New', old: { ar: 'قديم', en: 'Mubarak' }, alias: ['Ramses'] } } }), 'ramsis');
  assert.deepEqual([hit?.id, hit?.via], ['s', 'alias']);
  for (const q of ['', '  ', '!?', 'xqwzptk']) assert.deepEqual(ids(q), [], q);
  assert.equal(search(index, 'a', 3).length, 3);
});

test('normalize', () => {
  assert.equal(normalize('  الأُوبِـرا، ٣ '), 'اوبرا 3');
  assert.equal(normalize('El-Sayyeda  Zaynab'), normalize('sayeda zeinab'));
  assert.equal(normalize('10th R2'), '10th r2');
});
