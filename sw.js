// The game ships with its engine, workshop and field guide.
const CACHE_NAME = 'survival-game-v60-0.18.0';
const ASSETS = [
  './',
  './index.html',
  './models.html',
  './resources.html',
  './vendor/babylon.js',
  './manifest.json',
  './styles.css',
  './js/main.js',
  './js/game.js',
  './js/components/ground-batches.js',
  './js/utils.js',
  './js/resources.js',
  './js/settings.js',
  './js/gear.js',
  './js/view.js',
  './js/avatar.js',
  './js/movement.js',
  './js/pois.js',
  './js/difficulty.js',
  './js/defences.js',
  './js/raids.js',
  './js/components/raids.js',
  './js/bounties.js',
  './js/components/bounties.js',
  './js/seasons.js',
  './js/components/seasons.js',
  './js/components/pois.js',
  './js/models/pois.js',
  './js/models/avatar.js',
  './js/models/explorer.js',
  './js/models/stride.js',
  './js/dungeon.js',
  './js/creatures.js',
  './js/models/creatures.js',
  './js/models/relics.js',
  './js/models/guardian.js',
  './js/models/motion.js',
  './js/models/fauna.js',
  './js/models/woodland.js',
  './js/models/caverns.js',
  './js/models/depths.js',
  './js/models/frontier.js',
  './js/models/legends.js',
  './js/models/arsenal.js',
  './js/models/tools.js',
  './js/models/wilderness.js',
  './js/models/grove.js',
  './js/models/meadow.js',
  './js/models/hearth.js',
  './js/models/timber.js',
  './js/models/stockade.js',
  './js/models/highlands.js',
  './js/models/camp.js',
  './js/components/terrain.js',
  './js/components/exploration.js',
  './js/components/building.js',
  './js/components/survival.js',
  './js/components/weather.js',
  './js/components/touch.js',
  './js/components/save.js',
  './js/components/player.js',
  './js/components/ui.js',
  './js/components/inventory.js',
  './js/components/animals.js',
  './js/components/combat.js',
  './js/components/sky.js',
  './js/components/audio.js',
  './js/components/effects.js',
  './js/components/progression.js',
  './js/components/creatures.js',
  './js/components/dungeon.js',
  './js/components/equipment.js',
  './js/components/view.js',
  './js/components/buffs.js',
  './js/regions.js',
  './js/archery.js',
  './js/perks.js',
  './js/components/regions.js',
  './js/components/archery.js',
  './js/components/perks.js',
  './js/legends.js',
  './js/map.js',
  './js/homestead.js',
  './js/components/legends.js',
  './js/components/homestead.js',
  './js/companion.js',
  './js/storage.js',
  './js/components/companion.js',
  './js/components/storage.js',
  './js/quality.js',
  './js/models/pool.js',
  './js/models/herd.js',
  './js/solids.js',
  './js/gamepad.js',
  './js/components/gamepad.js',
  './js/components/quality.js',
  './icons/icon-192x192.png',
  './icons/icon-512x512.png'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Fail install only when a core local asset is actually unavailable.
    await cache.addAll(ASSETS);
    // Cache the compressed sounds for offline play. Keep the
    // synthesizer available if any individual request fails.
    await Promise.allSettled(['bird', 'chest', 'chop', 'drip', 'growl', 'howl', 'mine', 'rattle', 'roar', 'shrine', 'stairs', 'thunder', 'timber', 'trap']
      .map(name => cache.add('./audio/' + name + '.mp3')));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith('survival-game-') && name !== CACHE_NAME)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const local = url.origin === self.location.origin;
  if (!local) return;

  event.respondWith((async () => {
    const saved = await caches.match(request);
    if (saved) return saved;
    try {
      const response = await fetch(request);
      if (response && response.ok) {
        // Store a clone for next time; never cache opaque failed requests.
        const cache = await caches.open(CACHE_NAME);
        event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
      }
      return response;
    } catch (error) {
      if (request.mode === 'navigate') {
        const fallback = await caches.match('./index.html');
        if (fallback) return fallback;
      }
      return Response.error();
    }
  })());
});
