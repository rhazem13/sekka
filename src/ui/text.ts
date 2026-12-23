import type { Lang } from './map.ts';

const ar = {
  title: 'سكة | خريطة مواصلات القاهرة', name: 'سكة',
  from: 'من', to: 'إلى', fromHint: 'هتركب منين؟', toHint: 'رايح فين؟', swap: 'اعكس الاتجاه', clear: 'امسح', nearest: 'أقرب محطة ليّا',
  noMatch: 'مفيش محطة بالاسم ده. جرّب جزء من الاسم، أو اختارها من الخريطة.',
  notOpen: 'لسه ما فتحتش', locating: 'بحدد مكانك…', geoDenied: 'المتصفح مش سامح بتحديد المكان. اختار المحطة بالاسم أو من الخريطة.', geoFar: 'أقرب محطة مفتوحة بعيدة عنك',
  fastest: 'الأسرع', fewer: 'تغييرات أقل', cheaper: 'أرخص', route: 'المسار',
  pound: 'جنيه', about: 'حوالي', direction: 'اتجاه', or: 'أو', board: 'اركب', change: 'غيّر في', walk: 'امشي',
  ticket: 'تذكرة', stops: 'محطات', changesTitle: 'التغييرات', noChange: 'ولا تغيير', share: 'ابعت الرحلة', copied: 'اللينك اتنسخ', wait: 'انتظار', metre: 'متر',
  building: 'خطوط تحت الإنشاء', zoomIn: 'قرّب', zoomOut: 'بعّد', whole: 'الخريطة كلها',
  other: 'English', lines: 'الخطوط', first: 'أول', last: 'وآخر', train: 'قطر', bus: 'أتوبيس', every: 'كل', under: 'تحت الإنشاء',
  goFrom: 'اركب من هنا', goTo: 'رايح هنا', near: 'حواليها', formerly: 'اسمها قبل كده', nextTo: 'تغيير مشي لـ', stepFree: 'مجهزة لكرسي متحرك', close: 'اقفل',
  info: 'المصادر', infoTitle: 'البيانات منين', checked: 'آخر مراجعة', unsure: 'مش كله مؤكد', map: 'خريطة مواصلات القاهرة الكبرى. اختار المحطات بالبحث.',
  notNow: 'مش شغال في الوقت ده.',
  estimate: 'الوقت تقديري: المسافة على سرعة الخط، وفوقها نص الوقت بين كل قطر والتاني.', same: 'اختار محطتين مختلفتين.', panel: 'تخطيط الرحلة', open: 'مفتوحة',
};
const en: typeof ar = {
  title: 'Sikka | Cairo transit map', name: 'Sikka',
  from: 'From', to: 'To', fromHint: 'Where are you starting?', toHint: 'Where to?', swap: 'Reverse the trip', clear: 'Clear', nearest: 'Nearest station to me',
  noMatch: 'No station with that name. Try part of it, or tap one on the map.',
  notOpen: 'Not open yet', locating: 'Finding you…', geoDenied: 'The browser is blocking your location. Pick a station by name or on the map.', geoFar: 'The nearest open station is far from you',
  fastest: 'Fastest', fewer: 'Fewer changes', cheaper: 'Cheaper', route: 'Route',
  pound: 'EGP', about: 'About', direction: 'Towards', or: 'or', board: 'Take', change: 'Change at', walk: 'Walk',
  ticket: 'ticket', stops: 'stops', changesTitle: 'Changes', noChange: 'None', share: 'Share this trip', copied: 'Link copied', wait: 'wait', metre: 'm',
  building: 'Lines under construction', zoomIn: 'Zoom in', zoomOut: 'Zoom out', whole: 'Whole map',
  other: 'العربية', lines: 'Lines', first: 'First', last: 'last', train: 'train', bus: 'bus', every: 'Every', under: 'Being built',
  goFrom: 'Start here', goTo: 'Go here', near: 'Nearby', formerly: 'Formerly', nextTo: 'Walk to', stepFree: 'Step-free access', close: 'Close',
  info: 'Sources', infoTitle: 'Where the data comes from', checked: 'Last checked', unsure: 'partly confirmed', map: 'Map of Greater Cairo rail and rapid transit. Use the search fields to choose stations.',
  notNow: 'is not running at this hour.',
  estimate: 'Times are estimates: distance at each line’s published speed, plus half the gap between trains.', same: 'Pick two different stations.', panel: 'Trip planner', open: 'Open',
};
export const words = { ar, en };

const arNum = new Intl.NumberFormat('ar-EG', { useGrouping: false }), enNum = new Intl.NumberFormat('en', { useGrouping: false });
export const num = (n: number, lang: Lang) => (lang === 'ar' ? arNum : enNum).format(n);
export const digits = (s: string, lang: Lang) => (lang === 'ar' ? s.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]) : s);

/** Counted nouns: Arabic needs one, two, 3 to 10, and the rest. */
const nouns = {
  stop: { ar: ['محطة واحدة', 'محطتين', 'محطات', 'محطة'], en: ['stop', 'stops'] },
  change: { ar: ['تغيير واحد', 'تغييرين', 'تغييرات', 'تغيير'], en: ['change', 'changes'] },
  ticket: { ar: ['تذكرة واحدة', 'تذكرتين', 'تذاكر', 'تذكرة'], en: ['ticket', 'tickets'] },
  minute: { ar: ['دقيقة', 'دقيقتين', 'دقايق', 'دقيقة'], en: ['min', 'min'] },
};
export function count(n: number, noun: keyof typeof nouns, lang: Lang) {
  if (lang === 'en') return `${n} ${nouns[noun].en[n === 1 ? 0 : 1]}`;
  const [one, two, few, many] = nouns[noun].ar;
  return n === 1 ? one : n === 2 ? two : `${num(n, lang)} ${n >= 3 && n <= 10 ? few : many}`;
}
/** The noun alone, for a number set in large type beside it. */
export const unit = (n: number, noun: keyof typeof nouns, lang: Lang) => (lang === 'en' ? nouns[noun].en[n === 1 ? 0 : 1] : nouns[noun].ar[n >= 3 && n <= 10 ? 2 : 3]);
/** Last trains run past midnight: 24:30 and 00:30 both read as 12:30 am. */
export function clock(hhmm: string, lang: Lang) {
  const [h, m] = hhmm.split(':').map(Number), h24 = h % 24, h12 = h24 % 12 || 12;
  const t = `${h12}${m ? `:${String(m).padStart(2, '0')}` : ''}`;
  return lang === 'en' ? `${t} ${h24 < 12 ? 'am' : 'pm'}` : `${digits(t, 'ar')} ${h24 < 5 ? 'بعد نص الليل' : h24 < 12 ? 'الصبح' : h24 < 18 ? 'العصر' : 'بالليل'}`;
}
