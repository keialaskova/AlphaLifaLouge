AlphaLifaLounge V3.0.3 - Reset All App Information

Added a global Reset all app data control in Settings > Your data & offline access.

Reset behavior:
- The reset button is visually separated as a destructive action.
- First confirmation explains that all saved app information will be removed.
- A second confirmation requires typing RESET exactly.
- Clears the app's local data keys: alpha-garden, alpha-garden-auto-backup, alpha-bible-web-cache, alpha-ph-holiday-cache, and any other localStorage keys in the app's alpha-garden-, alpha-bible-, or alpha-ph- namespaces.
- This includes profile preferences, tasks, habits, goals, planner/calendar/schedules, Finance income/expenses/transfers/account balances, savings, debt records, wellness, journal entries, memories, Bible reading/bookmarks/prayers, garden progress, reminders and automatic backups.
- Reloads the app with a fresh empty data store after successful reset.
- Does not remove the website files, PWA installation, logo, images, animations or service-worker app shell cache.
- Existing manual Export backup and Restore backup controls remain available.

Important:
- Reset is permanent unless the user has exported a backup.
- Reset only affects this browser/device. It does not clear other devices.
- It does not clear unrelated localStorage keys from other websites.

Release checks:
- app.js and sw.js syntax checks pass.
- Reset control, two-step confirmation and namespaced key removal verified.
- Finance transfer implementation remains present.
- ZIP integrity checks pass.
- Actual iPhone Safari testing remains pending.

GitHub deployment:
- For an existing V3.0.2 site, replace index.html, app.js, style.css, sw.js and manifest.json with the update package files.
- Keep the existing assets folder.
