# Sikka | سكة

A map of Cairo's rail and rapid bus network: the metro, the LRT, the monorail and the BRT. Pick two stations and it shows the route, the time, the changes and the ticket price.

**Live: https://rhazem13.github.io/sekka/**

خريطة مواصلات القاهرة: المترو والقطار الخفيف والمونوريل والأتوبيس الترددي. اختار محطتين وشوف المسار والوقت والتغييرات وسعر التذكرة.

This is my own demo project. It is not an official app and has no link to any transport operator. Check prices and times with the operator before you travel.

## What it does

- Finds routes across all four systems, including walks between nearby stations.
- Works out fares by each system's own rules.
- Searches station names in Arabic and English.
- Arabic and English interface, for phones and desktops.
- Works offline after the first visit.
- Lists the source of every kind of data inside the app, and marks what is an estimate.

## Built with

TypeScript and Vite, with no UI framework and no map library. The map is drawn from the project's own data, so there are no map tiles, accounts or tracking.

## Run it

```bash
npm ci
npm run dev      # http://localhost:4831
npm test
npm run build    # static files in dist/
```

Needs a current Node.js version that runs TypeScript files directly.

## Data and credits

- Station positions, tracks, roads and the Nile: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors. `src/data/geo.json` is derived from OpenStreetMap and is available under the [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). `tools/build-geo.mjs` holds the queries and the steps that made it.
- Positions were checked against [Wikidata](https://www.wikidata.org) (CC0).
- Fares, opening hours and station status come from the public pages listed in `src/data/network.ts`, last checked on 22 December 2026.
- Fonts: Mada, Signika and Qahiri, under the SIL Open Font License.

Code and design © 2026 Hazem Ragab.
