const CACHE = 'alpha-garden-v3-2-0-cozy';
const FILES = [
  'assets/my-journal/bible-still.png', 'assets/my-journal/bible.webp', 'assets/my-journal/journal-bg.webp', 'assets/my-journal/journal-still.png', 'assets/my-journal/journal.webp', 'assets/my-journal/memories-still.png', 'assets/my-journal/memories.webp', 'assets/my-journal/mood-still.png', 'assets/my-journal/mood.webp', 'assets/my-journal/notes-still.png', 'assets/my-journal/notes.webp',
  'assets/my-garden/bench.png', 'assets/my-garden/celebrate-still.png', 'assets/my-garden/celebrate.webp', 'assets/my-garden/daisy.png', 'assets/my-garden/empty.png', 'assets/my-garden/garden-bg.webp', 'assets/my-garden/idle-still.png', 'assets/my-garden/idle.webp', 'assets/my-garden/lantern.png', 'assets/my-garden/lavender.png', 'assets/my-garden/leafy.png', 'assets/my-garden/pink.png', 'assets/my-garden/plant-still.png', 'assets/my-garden/plant.webp', 'assets/my-garden/sprout.png', 'assets/my-garden/water-still.png', 'assets/my-garden/water.webp',
  './', 'index.html', 'style.css?v=320g', 'app.js?v=320g', 'manifest.json',
  'assets/tool-loops/tasks.webp', 'assets/tool-loops/habits.webp', 'assets/tool-loops/goals.webp', 'assets/tool-loops/planner.webp', 'assets/tool-loops/calendar.webp', 'assets/tool-loops/schedules.webp', 'assets/tool-loops/focus.webp', 'assets/tool-loops/finance.webp', 'assets/tool-loops/savings.webp', 'assets/tool-loops/debt-tracker.webp', 'assets/tool-loops/wellness.webp',
  'assets/tool-activity-illustrations.webp', 'assets/my-day-meadow.webp', 'assets/characters/reference-happy-reaction-still.png', 'assets/characters/reference-playful-together-still.png', 'assets/characters/reference-affectionate-pose-still.png',
  'assets/characters/my-day-picnic.webp', 'assets/characters/my-day-picnic-still.png',
  'assets/characters/desktop-idle.webp', 'assets/characters/phone-idle.webp', 'assets/phone-garden.jpg', 'assets/phone-illustrated.webp', 'assets/phone-intro.webp', 'assets/characters/phone-walk.webp', 'assets/path.webp', 'assets/journal.webp', 'assets/habits.webp',
  'assets/finance.webp', 'assets/wellness.webp', 'assets/morning.webp',
  'assets/afternoon.webp', 'assets/evening.webp',
  'assets/home-garden-background.png', 'assets/storybook-home-background.jpg',
  'assets/characters/bubu-dudu-walk-cycle.gif',
  'assets/characters/greeting_wave.gif', 'assets/characters/standing_smile.gif',
  'assets/characters/sleeping_together_original.gif', 'assets/characters/reading_garden.gif',
  'assets/characters/goal_celebration.gif', 'assets/characters/holding_books.gif',
  'assets/characters/goal_encouragement.gif', 'assets/characters/strawberry_picking.gif',
  'assets/characters/gardening_together.gif', 'assets/characters/reading_cozy.gif',
  'assets/characters/holding_hands.gif',
  'assets/characters/morning-idle-transparent.gif',
  'assets/characters/afternoon-idle-transparent.gif',
  'assets/characters/evening-idle-transparent.gif',
  'assets/characters/tap-reaction-transparent.gif',
  'assets/characters/reference-sweet-moment.gif',
  'assets/characters/reference-relaxed-idle.gif',
  'assets/characters/reference-playful-together.gif',
  'assets/characters/reference-happy-reaction.gif',
  'assets/characters/reference-affectionate-pose.gif',
  'assets/icons/checklist.png', 'assets/icons/sprout.png', 'assets/icons/gallery.png',
  'assets/icons/book.png', 'assets/icons/calendar.png', 'assets/icons/trophy.png',
  'assets/icons/settings.png', 'assets/icons/star_button.png', 'assets/icons/heart_button.png',
  'assets/icons/panda_memo.png', 'assets/icons/star.png', 'assets/icons/flower_patch.png',
  'assets/icons/happy_bear.png', 'assets/icons/flower_icon.png', 'assets/icons/app-192.png', 'assets/icons/app-512.png', 'assets/icons/favicon-32.png', 'assets/icons/favicon-64.png', 'assets/characters/holding_hands.gif'
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('alpha-garden-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  if(event.request.mode==='navigate'){event.respondWith(fetch(event.request).catch(()=>caches.match('index.html')));return;}
  event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
    const copy = response.clone();
    if (response.ok && new URL(event.request.url).origin === self.location.origin) caches.open(CACHE).then(cache => cache.put(event.request, copy));
    return response;
  })));
});

// Only notifications created by this app open its reminder center.
self.addEventListener('notificationclick',event=>{
 if(!event.notification.data?.reminders)return;
 event.notification.close();
 event.waitUntil((async()=>{
  const base=new URL(self.registration.scope),windows=await clients.matchAll({type:'window',includeUncontrolled:true});
  const current=windows.find(c=>{const u=new URL(c.url);return u.origin===base.origin&&u.pathname.startsWith(base.pathname)});
  if(current){await current.focus();current.postMessage({type:'alpha-open-reminders'});return}
  const url=new URL('index.html#reminders',base);await clients.openWindow(url.href);
 })());
});
