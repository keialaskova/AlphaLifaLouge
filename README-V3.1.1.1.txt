AlphaLifaLounge V3.1.1.1 - Character Studio Preview Mode

NEW PREVIEW MODE
- Added a Preview all outfits & accessories toggle inside Character Studio.
- Preview mode allows selection of every outfit and accessory even when quest-locked.
- Preview selection is temporary and held in in-memory state only.
- Preview mode uses a temporary style object passed to the character overlay renderer.
- Selecting a locked item in preview mode does not call the save function or modify db.characterStyle.
- Exiting Preview Mode clears temporary selections and returns the preview to the saved look.
- Clear preview choices resets the temporary preview without changing saved selections.
- Preview mode works independently on the Bubu and Dudu tabs.
- Normal mode still disables locked choices and saves only unlocked choices.
- Existing outfit unlock requirements and garden achievements are unchanged.
- Individual Bubu/Dudu accessory visibility is explicitly controlled by each character's accessory setting, including during preview.
- Leaving Character Studio clears preview mode and all temporary preview selections.

DEPLOYMENT
- For an existing V3.1.1 site, replace index.html, app.js, style.css, sw.js and manifest.json.
- Keep the existing assets folder and all other files.
- Supabase cloud sync, privacy PIN, memories, calendar, finance and existing app data are retained.
- Commit to GitHub Pages, wait for deployment, then hard-refresh.

VALIDATION
- app.js and sw.js Node syntax checks pass.
- Static checks confirm locked items are enabled only in Preview Mode and preview choices are stored in a temporary object.
- Preview rendering uses a temporary style object and does not invoke the save path.
- Existing saved style remains the source when preview mode is exited.
- Existing assets and offline cache entries are checked against package contents.
- ZIP integrity checks pass.
- Actual mobile/browser visual testing remains pending.
