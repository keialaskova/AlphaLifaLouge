AlphaLifaLouge - Clean Rebuild

This package contains the runtime files only:
- index.html, style.css, app.js, manifest.json, sw.js
- page backgrounds used by the app
- character GIFs referenced by the current activity mapping and homepage story
- icon PNGs referenced by the current interface and manifest

Removed:
- historical version README files
- duplicate copies of app.js/style.css/sw.js/index.html under assets/
- unused character previews and unused GIF/WebP duplicates
- unused decorative icon files and unused background images

Deployment:
Upload the contents of this folder to the root of the GitHub Pages repository.
Keep the folder structure exactly as packaged. Do not upload the outer ZIP folder itself.
The app continues using the existing localStorage key: alpha-garden.

V2.7.8:
- Full-screen Home without a toolbar; use the wooden signboard gear for Settings.
- Set a nickname and garden mode in Settings, then save. Auto follows device time.
- Upcoming events is in My Day and opens the existing Calendar.
- Profile name and mode are saved locally and included in JSON backups.
