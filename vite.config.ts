import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/**
 * Writes sw.js: every built file is stored on the first visit and served from there first, because the usual reader is
 * underground with a signal that hangs. A new build is fetched in the background and shows on the next visit.
 */
const offline = (): Plugin => ({
  name: 'offline',
  apply: 'build',
  generateBundle(_, bundle) {
    const pub = readdirSync('public'), files = ['./', ...Object.keys(bundle).filter((f) => f !== 'index.html'), ...pub];
    const hash = createHash('sha256');
    for (const f of Object.values(bundle)) hash.update(f.type === 'chunk' ? f.code : f.source);
    for (const f of pub) hash.update(readFileSync(`public/${f}`));
    this.emitFile({
      type: 'asset', fileName: 'sw.js',
      source: `const V='sikka-${hash.digest('hex').slice(0, 12)}',F=${JSON.stringify(files)};
addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'})))).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('sikka-')&&n!==V).map(n=>caches.delete(n)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
const k=e.request.mode==='navigate'?'./':e.request;e.respondWith(caches.match(k,{ignoreSearch:true,ignoreVary:true}).then(r=>r||fetch(e.request)))});`,
    });
  },
});

// Relative base: the folder works from any path on any static host.
export default defineConfig({ base: './', plugins: [offline()], build: { target: 'es2020',
    // Older targets make the minifier rewrite inset-inline into :lang() rules that then beat the phone layout.
    cssTarget: ['chrome105', 'safari16', 'firefox110'], assetsInlineLimit: 0 }, server: { host: '127.0.0.1' } });
