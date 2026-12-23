import type { LineId, Network, Geo, StationId, Trip, Ride } from '../data/types.ts';
import { buildGraph, planTrip, changeAt, hoursFor, runsAt } from '../core/route.ts';
import { buildIndex, nearest, search } from '../core/search.ts';
import { trackKm, metres } from '../core/geo.ts';
import { TransitMap, type Lang } from './map.ts';
import { buildScene, projector } from './scene.ts';
import { icon } from './icons.ts';
import { clock, count, num, unit, words } from './text.ts';

type Field = 'from' | 'to';
const save = (k: string, v: string) => { try { localStorage.setItem(`sikka.${k}`, v); } catch { /* private mode */ } };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const $ = <T extends HTMLElement>(q: string, root: ParentNode = document) => root.querySelector<T>(q)!;

export function start(net: Network, geo: Geo) {
  const html = document.documentElement;
  const graph = buildGraph(net, (a, b) => trackKm(geo, a, b) ?? metres(geo.stations[a], geo.stations[b]) / 1000);
  const index = buildIndex(net), scene = buildScene(net, geo), project = projector(geo);
  const map = new TransitMap($('#map'), net, scene);
  if (import.meta.env.DEV || location.search.includes('probe')) Object.assign(window, { sikka: { map, net, scene } });
  let lang = html.lang as Lang, T = words[lang];
  let ends: Record<Field, StationId | null> = { from: null, to: null };
  let trips: Trip[] = [], choice = 0, station: StationId | null = null, focus: LineId | null = null, building = false, note = '';
  let typing: Field | null = null, hits: StationId[] = [], active = -1;

  const name = (id: StationId) => esc(net.stations[id][lang]);
  const isOpen = (id: StationId) => !net.stations[id].building && Object.values(net.lines).some((l) => l.patterns.some((p) => p.status === 'open' && p.stations.includes(id)));
  const linesAt = (id: StationId, all = false) => (Object.entries(net.lines) as [LineId, Network['lines'][LineId]][])
    .filter(([, l]) => l.patterns.some((p) => (all || p.status === 'open') && p.stations.includes(id))).map(([k]) => k);
  const bullet = (id: LineId, hollow = false) => {
    const { system } = net.lines[id];
    return `<span class="bullet${system === 'metro' ? '' : ' box'}${hollow ? ' hollow' : ''}" style="--c:var(--${id})" aria-hidden="true">${system === 'metro' ? num(+id[1], lang) : icon[system]}</span>`;
  };

  /** Official line colours. */
  function paint() {
    for (const [id, l] of Object.entries(net.lines)) html.style.setProperty(`--${id}`, l.color);
    map.restyle();
  }

  // ---- frame ----

  const app = $('#app');
  function frame() {
    T = words[lang];
    document.title = T.title;
    const tool = (act: string, label: string, body: string, extra = '') => `<button type="button" class="tool" data-act="${act}" aria-label="${label}" title="${label}" ${extra}>${body}</button>`;
    app.innerHTML = `
      <header class="sign head">
        <div class="brand">${lang === 'ar' ? 'سكة' : `<span lang="ar">سكة</span>Sikka`}</div>
        ${tool('lang', T.other, lang === 'ar' ? 'EN' : '<span class="ain" lang="ar">ع</span>')}
        ${tool('info', T.info, icon.info)}
      </header>
      <main class="board" aria-label="${T.panel}">
        <form class="search" role="search" onsubmit="return false">
          <div class="grip"></div>
          <div class="fields">
            <div class="pins" aria-hidden="true">${icon.dot}${icon.star}</div>
            ${(['from', 'to'] as Field[]).map((f) => `
              <div class="field" style="grid-column:2">
                <label for="${f}">${T[f]}</label>
                <input id="${f}" data-field="${f}" role="combobox" aria-expanded="false" aria-controls="hits" aria-autocomplete="list" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" placeholder="${f === 'from' ? T.fromHint : T.toHint}" />
                <button type="button" data-act="clear" data-field="${f}" aria-label="${T.clear}" hidden>${icon.clear}</button>
              </div>`).join('')}
            <button type="button" class="swap" data-act="swap" aria-label="${T.swap}" title="${T.swap}">${icon.swap}</button>
          </div>
        </form>
        <div class="body" tabindex="-1"></div>
      </main>
      <p class="credit"><span dir="ltr">© 2026 Hazem Ragab</span><button type="button" data-act="info" dir="ltr">Map data © OpenStreetMap</button></p>
      <div class="controls">
        <div class="ctl"><button type="button" data-act="building" aria-pressed="${building}" title="${T.building}"><span class="dash"></span>${T.under}</button></div>
        <div class="ctl zoom">
          <button type="button" data-act="out" aria-label="${T.zoomOut}" title="${T.zoomOut}">${icon.minus}</button>
          <button type="button" data-act="whole" aria-label="${T.whole}" title="${T.whole}">${icon.whole}</button>
          <button type="button" data-act="in" aria-label="${T.zoomIn}" title="${T.zoomIn}">${icon.plus}</button>
        </div>
      </div>
      <div role="status" aria-live="polite"></div>`;
    map.setLang(lang, T.map);
    grip();
    fillFields();
    body();
  }
  function fillFields() {
    for (const f of ['from', 'to'] as Field[]) {
      const input = $<HTMLInputElement>(`#${f}`), id = ends[f];
      if (typing !== f) input.value = id ? net.stations[id][lang] : '';
      $(`.field [data-act=clear][data-field=${f}]`).hidden = !input.value;
    }
  }

  // ---- body of the board: suggestions, station, trip or lines ----

  const markDown = (ids: LineId[], hollow = false) => `<span class="marks">${ids.map((l) => bullet(l, hollow)).join('')}</span>`;
  function body() {
    const el = $('.body');
    const input = typing && $<HTMLInputElement>(`#${typing}`);
    for (const f of ['from', 'to']) $(`#${f}`).setAttribute('aria-expanded', String(typing === f));
    if (input) el.innerHTML = suggestions(input.value);
    else if (station) el.innerHTML = stationView(station);
    else if (trips.length) el.innerHTML = tripView();
    else el.innerHTML = homeView();
    $('.board').dataset.view = typing ? 'typing' : station ? 'station' : trips.length ? 'trip' : 'home';
    sheet();
  }
  function suggestions(q: string) {
    const typed = q.trim() && !(typing && ends[typing] && q === net.stations[ends[typing]!][lang]);
    hits = typed ? search(index, q, 8).map((h) => h.id) : [];
    if (active >= hits.length) active = -1;
    const here = `<button type="button" class="near-me" data-act="near">${icon.here}${T.nearest}</button>`;
    if (!typed) return here + (note ? `<p class="note">${note}</p>` : '');
    if (!hits.length) return `<p class="note">${T.noMatch}</p>${here}`;
    return `<ul id="hits" role="listbox">${hits.map((id, i) => {
      const open = isOpen(id), ls = linesAt(id, !open), s = net.stations[id];
      const under = open ? ls.map((l) => net.lines[l][lang]).join('، ').replaceAll('، ', lang === 'ar' ? '، ' : ', ') : T.notOpen;
      return `<li id="hit${i}" class="row" role="option" aria-selected="${i === active}" ${open ? '' : 'aria-disabled="true"'} data-hit="${id}">${markDown(ls, !open)}<b>${esc(s[lang])}</b><small>${under}</small></li>`;
    }).join('')}</ul>`;
  }
  function homeView() {
    const rows = (Object.keys(net.lines) as LineId[]).map((id) => ({ id, open: net.lines[id].patterns.some((p) => p.status === 'open') }));
    const row = ({ id, open }: { id: LineId; open: boolean }) => {
      const l = net.lines[id], n = new Set(l.patterns.filter((p) => p.status === (open ? 'open' : 'building')).flatMap((p) => p.stations).filter((s) => !open || !net.stations[s].building)).size;
      const main = l.patterns.reduce((a, p) => (p.stations.length > a.length ? p.stations : a), [] as StationId[]);
      return `<button type="button" class="row" data-act="line" data-line="${id}" aria-pressed="${focus === id}">${markDown([id], !open)}<b>${esc(l[lang])}</b><small>${name(main[0])} – ${name(main[main.length - 1])}</small><span class="end">${count(n, 'stop', lang)}</span></button>${open && focus === id ? `<p class="price">${hours(id, [])}. ${esc(l.hours.note?.[lang] ?? '')}</p>` : ''}`;
    };
    return `<button type="button" class="near-me" data-act="near">${icon.here}${T.nearest}</button>${note ? `<p class="note">${note}</p>` : ''}
      <div class="lines">${rows.filter((r) => r.open).map(row).join('')}</div>
      <div class="lines"><h2>${T.under}</h2>${rows.filter((r) => !r.open).map(row).join('')}</div>`;
  }
  /** Lines on the trip that will have stopped, or not started yet, when the rider gets to them leaving now. */
  function closed(trip: Trip) {
    const [h, m] = new Date().toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' }).split(':').map(Number);
    let at = h * 60 + m;
    const shut = new Map<LineId, Ride>();
    trip.legs.forEach((leg, i) => {
      if (leg.kind === 'ride') {
        at += leg.wait + (trip.legs[i - 1]?.kind === 'ride' ? changeAt(net, leg.stops[0]) : 0);
        if (!runsAt(hoursFor(net.lines[leg.line], leg.stops), at)) shut.set(leg.line, leg);
      }
      at += leg.minutes;
    });
    return [...shut].map(([id, ride]) => `<p class="late">${bullet(id)}<span>${esc(net.lines[id][lang])} ${T.notNow}<br>${hours(id, ride.stops)}</span></p>`).join('');
  }
  const hours = (id: LineId, stops: StationId[]) => {
    const { first, last } = hoursFor(net.lines[id], stops);
    const ride = net.lines[id].system === 'brt' ? T.bus : T.train;
    return `${T.first} ${ride} ${clock(first, lang)}${lang === 'ar' ? '،' : ','} ${T.last} ${ride} ${clock(last, lang)}`;
  };
  const towards = (r: Ride) => r.towards.map(name).join(` ${T.or} `);
  function tripView() {
    const trip = trips[choice], systems = { metro: { ar: 'مترو', en: 'Metro' }, lrt: { ar: 'قطار خفيف', en: 'LRT' }, monorail: { ar: 'مونوريل', en: 'Monorail' }, brt: { ar: 'ترددي', en: 'BRT' } };
    const kind = (i: number) => (i === 0 ? T.fastest : trips[1].changes < trips[0].changes ? T.fewer : T.cheaper);
    const picks = trips.length < 2 ? '' : `<div class="picks" role="group" aria-label="${T.route}">${trips.map((t, i) =>
      `<button type="button" data-act="choose" data-i="${i}" aria-pressed="${i === choice}"><b>${kind(i)}</b>${num(t.minutes, lang)} ${unit(t.minutes, 'minute', lang)} · ${num(t.fare.total, lang)} ${T.pound}</button>`).join('')}</div>`;
    const ticket = `<div class="ticket"><div class="big${trip.minutes > 99 && trip.fare.total > 99 ? ' tight' : ''}">
        ${trip.fare.parts.length ? `<div><strong>${num(trip.fare.total, lang)}</strong>${T.pound}</div>` : ''}
        <div><em>${T.about}</em><strong>${num(trip.minutes, lang)}</strong>${unit(trip.minutes, 'minute', lang)}</div></div>
      <ul class="stubs">${trip.fare.parts.map((p) => `<li>${trip.fare.parts.length > 1 ? systems[p.system][lang] : lang === 'ar' ? `${T.ticket} ${systems[p.system].ar}` : `${systems[p.system].en} ${T.ticket}`}<b>${trip.fare.parts.length > 1 ? `${num(p.egp, lang)} ${T.pound}` : count(p.stops, 'stop', lang)}</b>${trip.fare.parts.length > 1 ? count(p.stops, 'stop', lang) : ''}</li>`).join('')}
        ${trip.fare.parts.length > 1 ? '' : `<li>${T.changesTitle}<b>${trip.changes ? num(trip.changes, lang) : T.noChange}</b></li>`}</ul>
      <div class="stripe"></div></div>`;
    const prices = trip.fare.parts.map((p) => net.fares[p.system].note).filter((n) => n).map((n) => `<p class="price">${esc(n![lang])}</p>`).join('');
    const steps: string[] = [];
    trip.legs.forEach((leg, i) => {
      const prev = trip.legs[i - 1], at = leg.kind === 'ride' ? leg.stops[0] : leg.from;
      const title = i && !(prev?.kind === 'walk') && leg.kind === 'ride' ? `${T.change} ${name(at)}` : name(at);
      const dot = `<span class="dot${i ? '' : ' end'}">${icon.star}</span>`;
      if (leg.kind === 'walk') {
        steps.push(`<li class="step">${dot}<h3>${title}</h3><span class="rail foot"></span><div class="do"><p>${T.walk} ${count(leg.minutes, 'minute', lang)} ${lang === 'ar' ? 'لمحطة' : 'to'} ${name(leg.to)} ${linesAt(leg.to).map((l) => bullet(l)).join('')}</p><span class="soft">${num(Math.round(leg.meters / 50) * 50, lang)} ${T.metre}</span></div></li>`);
        return;
      }
      const wait = leg.wait + (prev?.kind === 'ride' ? changeAt(net, at) : 0), mid = leg.stops.slice(1, -1), n = leg.stops.length - 1;
      const summary = `${count(n, 'stop', lang)} · ${count(leg.minutes, 'minute', lang)}${wait ? ` + ${num(wait, lang)} ${T.wait}` : ''}`;
      steps.push(`<li class="step" style="--c:var(--${leg.line})">${dot}<h3>${title}</h3><span class="rail"></span><div class="do">
        <p>${bullet(leg.line)}<span>${T.direction} ${towards(leg)}</span></p>
        ${mid.length ? `<details><summary>${summary}</summary><ol class="plain">${mid.map((s) => `<li><button type="button" data-act="open" data-id="${s}">${name(s)}</button></li>`).join('')}</ol></details>` : `<span class="soft">${summary}</span>`}</div></li>`);
    });
    const lastLeg = trip.legs[trip.legs.length - 1], end = lastLeg.kind === 'ride' ? lastLeg.stops[lastLeg.stops.length - 1] : lastLeg.to;
    steps.push(`<li class="step"><span class="dot end">${icon.star}</span><h3>${name(end)}</h3></li>`);
    return `${picks}${ticket}${prices}${closed(trip)}<ol class="steps">${steps.join('')}</ol><div class="actions"><button type="button" class="btn" data-act="share">${icon.share}${T.share}</button></div>`;
  }
  function stationView(id: StationId) {
    const s = net.stations[id], other = lang === 'ar' ? 'en' : 'ar', open = isOpen(id), ls = linesAt(id, !open);
    const walks = net.walks.filter((w) => (w.a === id || w.b === id) && isOpen(w.a) && isOpen(w.b)).map((w) => ({ to: w.a === id ? w.b : w.a, ...w }));
    return `<div class="station"><div><h1>${name(id)}</h1><p><bdi lang="${other}">${esc(s[other])}</bdi></p>${open ? '' : `<span class="tag">${T.notOpen}</span>`}</div>
        <button type="button" class="tool" data-act="close" aria-label="${T.close}">${icon.clear}</button></div>
      ${open ? `<div class="actions"><button type="button" class="btn" data-act="set" data-field="from">${T.goFrom}</button><button type="button" class="btn" data-act="set" data-field="to">${T.goTo}</button></div>` : ''}
      <div class="lines">${ls.map((l) => {
        const line = net.lines[l], ends = [...new Set(line.patterns.filter((p) => (open ? p.status === 'open' : true) && p.stations.includes(id)).flatMap((p) => [p.stations[0], p.stations[p.stations.length - 1]]))].filter((e) => e !== id);
        return `<div class="row">${markDown([l], !open)}<b>${esc(line[lang])}</b><small>${T.direction} ${ends.map(name).join(` ${T.or} `)}${open ? `<br>${hours(l, [id])}` : ''}</small></div>`;
      }).join('')}</div>
      ${walks.map((w) => `<button type="button" class="row" data-act="open" data-id="${w.to}">${markDown(linesAt(w.to))}<b>${T.nextTo} ${name(w.to)}</b><small>${count(w.minutes, 'minute', lang)}</small></button>`).join('')}
      ${s.near?.length ? `<h2>${T.near}</h2><ul class="plain">${s.near.map((n) => `<li>${esc(n[lang])}</li>`).join('')}</ul>` : ''}
      ${s.old ? `<h2>${T.formerly}</h2><p>${esc(s.old[lang])}</p>` : ''}
      ${s.access?.step_free ? `<h2>${T.stepFree}</h2><p>${esc(s.access.note[lang])}</p>` : ''}`;
  }

  // ---- state changes ----

  function url() {
    const q = new URLSearchParams();
    if (ends.from) q.set('from', ends.from);
    if (ends.to) q.set('to', ends.to);
    if (choice) q.set('way', '2');
    history.replaceState(null, '', q.size ? `?${q}` : location.pathname);
  }
  function plan(way = 0) {
    trips = ends.from && ends.to ? planTrip(graph, ends.from, ends.to) : [];
    choice = Math.min(way, Math.max(0, trips.length - 1));
    note = ends.from && ends.from === ends.to ? T.same : '';
    station = null; focus = null;
    map.pick(null); map.setFocus(null);
    show();
  }
  function show(fly = true) {
    const trip = trips[choice] ?? null;
    fillFields(); body(); url();
    map.setTrip(trip);
    if (!fly) return;
    if (trip) map.fit(trip.legs.flatMap((l) => (l.kind === 'ride' ? l.path : [l.from, l.to])));
    else if (ends.from || ends.to) map.fit([ends.from ?? ends.to!], { maxZoom: 40 });
    if (!trip) map.pick(ends.from ?? ends.to);
  }
  function choose(f: Field, id: StationId) {
    ends[f] = id;
    typing = null; active = -1;
    $<HTMLInputElement>(`#${f}`).blur();
    const other: Field = f === 'from' ? 'to' : 'from';
    plan();
    if (!ends[other] && !matchMedia('(pointer: coarse)').matches) $(`#${other}`).focus();
  }
  function openStation(id: StationId | null) {
    typing = null; station = id;
    (document.activeElement as HTMLElement | null)?.blur();
    if (id) { map.pick(id); } else { map.pick(trips.length ? null : ends.from ?? ends.to); }
    body();
  }
  function locate() {
    const f: Field = typing ?? (ends.from ? 'to' : 'from');
    note = T.locating; body();
    if (!navigator.geolocation) { note = T.geoDenied; body(); return; }
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const here: [number, number] = [coords.longitude, coords.latitude], [best] = nearest(geo, net, here, 1);
      map.setMe(project(here));
      note = '';
      choose(f, best.id);
      if (best.metres > 5000) { note = `${T.geoFar}: ${num(Math.round(best.metres / 1000), lang)} ${lang === 'ar' ? 'كم' : 'km'}`; body(); }
    }, () => { note = T.geoDenied; body(); }, { timeout: 12000, maximumAge: 60000, enableHighAccuracy: true });
  }
  async function share() {
    const trip = trips[choice], link = location.href, text = `${net.stations[ends.from!][lang]} – ${net.stations[ends.to!][lang]}: ${num(trip.minutes, lang)} ${unit(trip.minutes, 'minute', lang)}, ${num(trip.fare.total, lang)} ${T.pound}`;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: T.title, text, url: link }); } catch { /* closed */ } return; }
    try { await navigator.clipboard.writeText(link); toast(T.copied); } catch { prompt(T.share, link); }
  }
  function toast(text: string) {
    const el = $('[role=status]');
    el.innerHTML = `<div class="toast">${esc(text)}</div>`;
    setTimeout(() => (el.innerHTML = ''), 2400);
  }
  /** Aim the camera at whatever matters now. */
  function view(animate = true) {
    const trip = trips[choice];
    if (trip) map.fit(trip.legs.flatMap((l) => (l.kind === 'ride' ? l.path : [l.from, l.to])), { animate });
    else if (focus) map.fit(net.lines[focus].patterns.flatMap((p) => p.stations), { animate });
    else if (innerWidth < 720) map.fit(CORE, { animate });
    else map.fit(null, { animate });
  }
  function sources() {
    const d = document.createElement('dialog');
    d.innerHTML = `<h1>${T.infoTitle}<button type="button" class="tool" aria-label="${T.close}">${icon.clear}</button></h1>
      <p>${T.checked}: ${new Date(net.checked).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. ${T.estimate}</p>
      <ul>${Object.values(net.sources).map((s) => `<li><b>${esc(s.title[lang])}</b>${s.confirmed ? '' : ` (${T.unsure})`}<br>${s.urls.map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${new URL(u).hostname.replace('www.', '')}</a>`).join('')}</li>`).join('')}
      <li><b>${lang === 'ar' ? 'أماكن المحطات والنيل' : 'Station positions and the Nile'}</b>${lang === 'ar' ? ' (محطات الترددي مكانها تقريبي)' : ' (BRT stops are approximate)'}<br><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" dir="ltr">© OpenStreetMap contributors (ODbL)</a><a href="https://www.wikidata.org" target="_blank" rel="noopener noreferrer" dir="ltr">Wikidata (CC0)</a></li></ul>`;
    d.addEventListener('click', (e) => { if (e.target === d || (e.target as Element).closest('.tool')) d.close(); });
    d.addEventListener('close', () => d.remove());
    app.append(d);
    d.showModal();
  }

  // ---- sheet and insets ----

  const phone = () => innerWidth < 720 && innerHeight >= 480;
  let pulled: number | null = null;
  function sheet() {
    const board = $('.board'), top = $('.search').offsetHeight, max = innerHeight - 72, v = board.dataset.view;
    if (phone()) {
      const h = pulled ?? (v === 'typing' ? max : v === 'trip' ? Math.min(max, innerHeight * 0.62, top + ($('.ticket').offsetTop - $('.body').offsetTop) + $('.ticket').offsetHeight + 14) : v === 'station' ? Math.min(max, top + Math.min(250, $('.body').scrollHeight)) : top + 58);
      board.style.setProperty('--sheet', `${Math.round(h)}px`);
      map.setInsets({ l: 0, r: 0, t: 124, b: Math.min(h, innerHeight * 0.62) });
    } else {
      board.style.removeProperty('--sheet');
      const r = $('.head').getBoundingClientRect(), w = r.width + 14;
      map.setInsets(lang === 'ar' ? { l: 0, r: w, t: 0, b: 40 } : { l: w, r: 0, t: 0, b: 40 });
    }
  }
  function grip() {
    const bar = $('.search'), board = $('.board');
    let y = 0, h0 = 0, on = false, moved = false;
    bar.addEventListener('pointerdown', (e) => { if (!phone() || (e.target as Element).closest('input,button')) return; on = true; moved = false; y = e.clientY; h0 = board.offsetHeight; bar.setPointerCapture(e.pointerId); });
    bar.addEventListener('pointermove', (e) => { if (!on) return; if (Math.abs(e.clientY - y) > 4) moved = true; if (moved) { board.classList.add('drag'); board.style.setProperty('--sheet', `${Math.min(innerHeight - 72, Math.max(bar.offsetHeight, h0 + y - e.clientY))}px`); } });
    const end = () => {
      if (!on) return;
      on = false;
      board.classList.remove('drag');
      const h = board.offsetHeight, low = bar.offsetHeight, max = innerHeight - 72, mid = Math.round(innerHeight * 0.5);
      pulled = moved ? [low, mid, max].reduce((a, b) => (Math.abs(b - h) < Math.abs(a - h) ? b : a)) : h0 > mid - 10 ? null : max;
      sheet();
    };
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);
  }

  // ---- events ----

  app.addEventListener('click', (e) => {
    const hit = (e.target as Element).closest<HTMLElement>('[data-hit]');
    if (hit && typing) { if (isOpen(hit.dataset.hit!)) choose(typing, hit.dataset.hit!); else openStation(hit.dataset.hit!); return; }
    const el = (e.target as Element).closest<HTMLElement>('[data-act]');
    if (!el) return;
    const { act, field, id, line, i } = el.dataset;
    pulled = null;
    switch (act) {
      case 'lang': lang = lang === 'ar' ? 'en' : 'ar'; html.lang = lang; html.dir = lang === 'ar' ? 'rtl' : 'ltr'; save('lang', lang); frame(); view(false); $('[data-act=lang]').focus(); break;
      case 'info': sources(); break;
      case 'clear': ends[field as Field] = null; typing = field as Field; $<HTMLInputElement>(`#${field}`).value = ''; plan(); $(`#${field}`).focus(); break;
      case 'swap': ends = { from: ends.to, to: ends.from }; plan(); break;
      case 'near': locate(); break;
      case 'choose': choice = +i!; show(); break;
      case 'share': void share(); break;
      case 'open': openStation(id!); map.fit([id!], { maxZoom: 44 }); break;
      case 'close': openStation(null); break;
      case 'set': { const s = station!; station = null; choose(field as Field, s); break; }
      case 'line': {
        focus = focus === line ? null : (line as LineId);
        const under = !!focus && net.lines[focus].patterns.every((p) => p.status === 'building');
        if (under && !building) toggleBuilding(true);
        map.pick(null); map.setFocus(focus); body(); view();
        break;
      }
      case 'building': toggleBuilding(!building); if (!trips.length) view(); break;
      case 'in': map.zoomBy(1.6); break;
      case 'out': map.zoomBy(1 / 1.6); break;
      case 'whole': map.fit(null); break;
    }
  });
  function toggleBuilding(on: boolean) { building = on; map.setBuilding(on); $('[data-act=building]').setAttribute('aria-pressed', String(on)); }
  app.addEventListener('focusin', (e) => {
    const f = (e.target as HTMLElement).dataset?.field as Field | undefined;
    if (!f || (e.target as HTMLElement).tagName !== 'INPUT') return;
    typing = f; active = -1; pulled = null; note = '';
    (e.target as HTMLInputElement).select();
    body();
  });
  app.addEventListener('focusout', (e) => {
    if ((e.target as HTMLElement).tagName !== 'INPUT') return;
    const to = e.relatedTarget as Element | null;
    if (to?.closest('.body')) return;
    setTimeout(() => { if (typing && document.activeElement?.id !== typing && !document.activeElement?.closest('.body')) { typing = null; fillFields(); body(); } }, 160);
  });
  app.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    if (!el.dataset.field) return;
    $(`.field [data-act=clear][data-field=${el.dataset.field}]`).hidden = !el.value;
    active = el.value.trim() ? 0 : -1;
    body();
  });
  app.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (typing) { (e.target as HTMLElement).blur(); } else if (station) openStation(null); return; }
    if (!typing || (e.target as HTMLElement).tagName !== 'INPUT') return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      active = hits.length ? (active + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length : -1;
      document.querySelectorAll('[data-hit]').forEach((el, i) => el.setAttribute('aria-selected', String(i === active)));
      (e.target as HTMLElement).setAttribute('aria-activedescendant', `hit${active}`);
      $(`#hit${active}`)?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') { const id = hits[Math.max(0, active)]; if (id && isOpen(id)) choose(typing, id); }
  });
  map.onTap = (id) => {
    if (id && typing && isOpen(id)) return choose(typing, id);
    pulled = null;
    if (id) return openStation(id);
    if (station) openStation(null);
    else if (focus) { focus = null; map.setFocus(null); body(); }
  };
  let resized = 0;
  addEventListener('resize', () => { clearTimeout(resized); resized = window.setTimeout(() => { sheet(); if (!typing) view(false); }, 180); });

  // ---- first paint ----

  const CORE = ['kit-kat', 'giza', 'malek-saleh', 'abbassiya', 'massara'];
  const q = new URLSearchParams(location.search), valid = (id: string | null) => (id && net.stations[id] && isOpen(id) ? id : null);
  ends = { from: valid(q.get('from')), to: valid(q.get('to')) };
  frame();
  paint();
  map.fit(null, { animate: false });
  if (ends.from || ends.to) plan(q.get('way') === '2' ? 1 : 0);
  else if (innerWidth < 720) setTimeout(() => { if (!trips.length && !typing) map.fit(CORE); }, 500);
  document.fonts.ready.then(() => map.setLang(lang, T.map));
}
