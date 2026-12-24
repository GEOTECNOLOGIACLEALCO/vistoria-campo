// Guarda o app e a base de talhões no aparelho para abrir sem internet.
// Ao publicar mudança em qualquer arquivo, troque a versão.
const VERSAO = '20261224-105741';
const ARQUIVOS = ['./', 'index.html', 'estilo.css', 'config.js', 'comum.js', 'nuvem.js', 'campo.js', 'manifest.json', 'icone.svg',
  'escritorio.html', 'escritorio.css', 'analise.js', 'relatorio.js', 'escritorio.js', 'clealco.png',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css', 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSAO).then(async c => {
  await c.addAll(ARQUIVOS.map(u => new Request(u, { cache: 'reload' }))); // sem isso, o navegador pode devolver a cópia antiga dele
  await c.add('dados/talhoes.json').catch(() => {}); // só existe na demonstração; com nuvem a base vem do Supabase
}).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method === 'GET') e.respondWith(caches.match(e.request).then(r => r || fetch(e.request))); });
