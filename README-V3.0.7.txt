AlphaLifaLounge V3.0.7 - Bubu & Dudu Customization

Wardrobe:
- Added a Dress Up panel in My Garden.
- Bubu and Dudu have separate outfit selections.
- Available styles: Classic (default), Cozy Scarf, Garden Apron, Celebration and Holiday Sweater.
- Visual clothing overlays are applied on top of existing transparent character artwork; no source character GIFs were replaced.
- Accessory choices for both characters: None, Flower Crown, Sweet Ribbon, Little Backpack and Star Pin.
- Progress-based unlocks:
  - Cozy Scarf at 2 lifetime garden blooms.
  - Garden Apron at 3 lifetime garden blooms.
  - Celebration outfit after 5 completed tasks.
  - Holiday Sweater at 8 lifetime garden blooms.
  - Flower Crown at 2 lifetime garden blooms.
  - Sweet Ribbon after 3 completed tasks.
  - Little Backpack after 5 completed tasks.
  - Star Pin after 5 Bible chapters marked read.
- Customization is saved in db.characterStyle and included in existing app backup/restore and full reset.

Seasonal themes:
- Auto, Spring, Valentine, Birthday and Christmas.
- Auto selects Christmas in December, Valentine in early February, Spring in March-May, and Spring as the default outside those periods.
- Seasonal badge is shown on Home and My Garden.

Companion reactions:
- Home greeting text and idle sequence react to tasks completed today.
- Routine completions trigger encouragement.
- Existing Bible reading progress triggers a Scripture encouragement and book-holding animation.
- Garden blooms trigger garden encouragement and a flower-picking animation.
- Existing time-based greetings remain.
- Existing homepage signboard, reminders, settings, walking path and idle animations remain.

Implementation:
- Outfit/accessory overlays are CSS-based and sit over the existing transparent character images/GIFs.
- Original artwork, assets, finance, calendar and personal records remain unchanged.
- Service worker cache version: alpha-garden-v3-0-7.

Validation:
- app.js and sw.js Node syntax checks pass.
- Character progress, unlock rules, default style and daily task reaction tested in isolated Node tests.
- Existing asset references and service-worker cache entries checked.
- ZIP integrity checks pass.
- Actual iPhone/Android browser rendering and visual outfit alignment remain pending.

Deployment:
- For an existing V3.0.6 site, replace index.html, app.js, style.css, sw.js and manifest.json from the update ZIP.
- Keep the existing assets folder and all other files.
- Commit to GitHub Pages and hard-refresh after deployment.
