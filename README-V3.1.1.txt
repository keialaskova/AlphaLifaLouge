AlphaLifaLounge V3.1.1 - Character Studio

WHAT CHANGED
- Added a dedicated Character Studio page, separate from the My Garden page.
- My Garden > Dress Up now opens Character Studio.
- Character Studio has Bubu and Dudu tabs to choose which character to customize.
- Each character has an independent outfit selection: Classic, Cozy Scarf, Garden Apron, Celebration and Holiday Sweater.
- Each character has an independent accessory selection: None, Flower Crown, Sweet Ribbon, Little Backpack and Star Pin.
- Unlock requirements remain tied to saved garden blooms, all-time completed tasks and Bible chapters read.
- Fixed the all-time task unlock counter by exposing tasks in the character progress summary.
- Live preview uses the existing Bubu and Dudu animated character artwork with aligned CSS clothing/accessory overlays.
- Outfit details use layered collar, scarf tail, apron pocket and festive decoration shapes.
- Changes save immediately and apply to the homepage, My Garden and Character Studio preview.
- Added Reset active character and Reset both characters actions.
- Seasonal garden theme selection remains in Character Studio and continues to be shared with the homepage and My Garden.
- Existing older shared accessory data remains compatible: if individual Bubu/Dudu accessory values are missing, the old shared accessory is used as the fallback.
- Backup validation now accepts and validates individual accessory fields.
- Existing local data, finance, calendar, Memories, privacy PIN and Supabase cloud sync are retained.

IMPORTANT ARTWORK NOTE
- This release uses the current transparent/animated Bubu and Dudu artwork with CSS clothing/accessory layers. It does not replace the source GIF frames with newly redrawn costume animation sprites.
- Visual alignment should be reviewed on the deployed mobile layout; if a specific animation pose shifts, its overlay may need per-pose tuning.

VALIDATION
- app.js and sw.js Node syntax checks pass.
- Static checks confirm the dedicated route, Garden Dress Up navigation, individual outfit/accessory selectors, reset controls and expanded backup validation.
- Existing assets and service-worker cache references checked against the package.
- ZIP integrity checks pass.
- Real iPhone/Android visual testing remains pending.

DEPLOYMENT
- For an existing V3.1.0 site, replace index.html, app.js, style.css, sw.js and manifest.json from the update ZIP.
- Keep the existing assets folder and all other files.
- Supabase Cloud Sync remains in the Settings page. No Supabase SQL changes are required for Character Studio.
- Commit to GitHub Pages, wait for deployment, then hard-refresh the website.
