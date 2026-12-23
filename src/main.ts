import './style.css';
import { network } from './data/network.ts';
import geo from './data/geo.json';
import type { Geo } from './data/types.ts';
import { start } from './ui/app.ts';

start(network, geo as unknown as Geo);
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // A newer version was stored in the background: show it now instead of on the next visit.
  if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js'));
}
