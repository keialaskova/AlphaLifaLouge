AlphaLifaLounge V2.11.6 — Smart Reminders & Notifications
Cumulative update for V2.11.0 complete website or later.

INSTALL
Extract this ZIP. Replace index.html, app.js, style.css and sw.js in the
existing GitHub Pages repository root. Keep assets, manifest and all other
existing files. Wait for GitHub Pages deployment, then refresh the website.
Do not clear site data, which contains your existing records.

WHAT'S NEW
- Home and My Day bells show the current pending reminder list and open
  the new Reminder Center. The existing reminder count preference still
  controls the badges.
- Today, Next 7 days and Hidden today views. Open source pages directly.
- Snooze a reminder for 30 minutes, hide for the remainder of the day,
  or restore it. Completed source records stop appearing as pending.
  The center uses the real existing data; it does not create duplicate
  tasks, schedules, payments or garden records.
- Preferences for routines, tasks/plans/goals, habits, schedules,
  calendar/holidays, bills/savings, garden, Bible reading and focus.
  Set the daily agenda time, each routine time, garden/Bible times,
  and 0/5/10/15/30/60-minute advance notice for timed activities.
  Default times are 07:00 morning, 13:00 afternoon, 19:00 evening,
  08:00 agenda/Bible/garden, 15 minutes before activities. Alerts never
  schedule earlier than midnight on the activity's local date.
- Optional in-app alerts and optional OS notifications, both OFF by
  default. Open Reminder Center > Notification preferences, select
  Show in-app alerts and/or allow device notifications, select your
  preferences, then Save. Use Send test alert to check delivery.
  Native notifications use generic text rather than personal task,
  prayer, or financial details. A device notification opens the center.
- Focus/break completion alerts and Bible reminder suppresses after
  marking a chapter read that day.
- App checks due alerts on startup, visibility changes and every 30
  seconds while running. Daily reminders can be delivered late if the
  app opens after the configured time; timed activities only alert up
  to 30 minutes after start (or when a manually snoozed alert expires).
  Delivery history is local, per day, and not included in backups.
  Reminder preferences and hidden/snoozed state are included in backups.
- No server or cloud account, no external delivery service, and no
  guaranteed background notification while the app is closed, sleeping,
  or suspended. Device notifications require browser support, permission
  and a registered service worker on the deployed HTTPS site. On iPhone,
  compatible web apps may need to be added to the Home Screen first.
- V2.11.5 Bible and all existing features, artwork, record schemas, sticky
  navigation and UI alignment remain in place.

TESTS
JS syntax, ZIP integrity and the existing simulated desktop/mobile
regression suite passed. Added tests cover reminder center navigation,
category filtering, editable timing, seven-day view, snooze/hide/restore,
persisted preferences and hidden state, backup validation, notification
deduplication, mocked native notification API and preserved source
records. Attempted headless Chromium visual test but the required browser
binary was unavailable. Physical device alerts and live GitHub deployment
were not tested.
