const CACHE = 'alpha-garden-v3-3-7-2-soft';
const FILES = [
  'assets/characters/original-holding_hands-still.png',
  'assets/characters/original-sleeping_together-still.png',
  'assets/characters/original-tea_together-still.png',
  'garden-ui.webp', 'reports-garden.png', 'reward-garden.png', 'companion-styles.png', 'smart-calendar.png', 'money-garden.png',
  'assets/my-journal/bible-still.png', 'assets/my-journal/bible.webp', 'assets/my-journal/journal-bg.webp', 'assets/my-journal/journal-still.png', 'assets/my-journal/journal.webp', 'assets/my-journal/memories-still.png', 'assets/my-journal/memories.webp', 'assets/my-journal/mood-still.png', 'assets/my-journal/mood.webp', 'assets/my-journal/notes-still.png', 'assets/my-journal/notes.webp',
  'assets/my-garden/bench.png', 'assets/my-garden/celebrate-still.png', 'assets/my-garden/celebrate.webp', 'assets/my-garden/daisy.png', 'assets/my-garden/empty.png', 'assets/my-garden/garden-bg.webp', 'assets/my-garden/idle-still.png', 'assets/my-garden/idle.webp', 'assets/my-garden/lantern.png', 'assets/my-garden/lavender.png', 'assets/my-garden/leafy.png', 'assets/my-garden/pink.png', 'assets/my-garden/plant-still.png', 'assets/my-garden/plant.webp', 'assets/my-garden/sprout.png', 'assets/my-garden/water-still.png', 'assets/my-garden/water.webp',
  './', 'index.html', 'style.css?v=3372soft','modern-layout.css?v=3372soft', 'app.js?v=3372soft', 'manifest.json',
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
// Reuse only static illustrations from the known preceding release.
// Always fetch the new shell together so the active version stays coherent.
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const available=await caches.keys(),cache=await caches.open(CACHE),prior=['alpha-garden-v3-3-7-1-wear','alpha-garden-v3-3-7-day','alpha-garden-v3-3-6-cloud','alpha-garden-v3-3-5-night','alpha-garden-v3-3-4-sun','alpha-garden-v3-3-3-rain','alpha-garden-v3-3-2-weather','alpha-garden-v3-3-1-2-title','alpha-garden-v3-3-1-1-title','alpha-garden-v3-3-1-home','alpha-garden-v3-3-0-9-nav','alpha-garden-v3-3-0-8-simple','alpha-garden-v3-3-0-7-day','alpha-garden-v3-3-0-6-day','alpha-garden-v3-3-0-5-garden','alpha-garden-v3-3-0-4-background','alpha-garden-v3-3-0-3-classic','alpha-garden-v3-3-0-2-cozy'].find(key=>available.includes(key));
  const old=(await caches.keys()).includes(prior)?await caches.open(prior):null;
  const art=FILES.filter(path=>path.startsWith('assets/')||path.endsWith('.png'));
  await cache.addAll(FILES.filter(path=>!art.includes(path)).map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'})));
  const queue=art.slice();
  async function copyNext(){
   while(queue.length){
    const path=queue.shift(),hit=old&&await old.match(path);
    if(hit&&hit.ok)await cache.put(path,hit);
    else await cache.add(path)
   }
  }
  await Promise.all(Array.from({length:4},copyNext));await self.skipWaiting()
 })())
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith('alpha-garden-')&&key!==CACHE)await caches.delete(key);
  await self.clients.claim()
 })())
});
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET'||!req.url.startsWith(self.registration.scope))return;
 if(req.mode==='navigate'){
  event.respondWith(fetch(req).catch(()=>caches.open(CACHE).then(c=>c.match('index.html'))));return
 }
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE),hit=await cache.match(req);
  if(hit)return hit;
  const response=await fetch(req);
  if(response.ok&&req.url.startsWith(new URL('assets/',self.registration.scope).href))await cache.put(req,response.clone()).catch(()=>{});
  return response
 })())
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
