THE ALPHALIFALOUNGE — V2.11.0 COMPLETE WEBSITE
Release date: December 18, 2026

DEPLOYMENT (GitHub Pages)
1. Open the current website's Settings and export a personal backup first.
2. Extract the entire ZIP. Upload index.html, app.js, style.css, sw.js, manifest.json,
   and the assets folder to the same GitHub Pages publishing root (replace matching
   files). Do not upload the ZIP itself or an extra enclosing folder.
3. Keep the same published site URL/origin to retain the browser's existing local
   data. Wait for GitHub Pages to finish deploying, then reopen the page online.
4. If an older version remains cached, reload online. The new service worker uses
   versioned app and style URLs and removes the previous app cache on activation.
   Avoid clearing website data unless you have saved a backup.
5. If switching devices or origins, restore the exported JSON through Settings.

CONTENTS
- Homepage: personalized greeting, time-of-day modes, cottage-to-signboard walk
  and idle animations, wooden signboard, My Day, My Garden and My Journal links.
- My Day: routines, goals, progress, daily check-in/out, Everyday Tools.
- Eleven Everyday Tools: Tasks, Habits, Goals, Planner, Calendar, Schedules, Focus,
  Finance, Savings, Debt Tracker, Wellness.
- My Garden: planting, watering, harvest, flower collection, seed inventory,
  decorations, achievements and reports.
- My Journal: personal journal, Notes, Mood, Memories, Bible reflections.
- Shared reminders on Home and My Day; shared day activity/seed and mood/wellness
  data. Philippine national holiday calendar retains its previous built-in dates;
  outside its built-in years, online holiday feed entries are marked unverified.
- Settings and local JSON backup/restore. No cloud or cross-device synchronization,
  no background push or OS notifications; reminders appear inside the website.
- Existing character animations and artwork, resized small interface icons and
  correctly sized 192/512-pixel install icons.
- Service worker for offline access after assets successfully cache online.

VALIDATION
- JavaScript syntax checks passed.
- Simulated desktop and mobile functional regression tests passed for all
  updated pages, plus integrated reminders/garden/reward and backup validation,
  and mocked holiday-feed and service-worker tests.
- All 99 image assets decoded (45 animated files, 329 total frames).
- All static asset references, service-worker file list, and manifest icon
  dimensions verified. ZIP integrity verified.
- Real browser rendering, physical iPhone Safari, native installation, photo
  upload interaction, live holiday API response and actual GitHub deployment
  were not verified on this release. Test these after deployment.
- Browser storage is local and may be limited, especially when saving photos.
  Make backups regularly; backup JSON files may contain personal information.

Only website runtime files, assets and this release guide are included.
