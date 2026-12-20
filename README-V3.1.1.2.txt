AlphaLifaLounge V3.1.1.2 - Character Studio Visual Refinement

WHAT CHANGED
- Character Studio preview now uses reference-relaxed-idle.gif, a transparent, bag-free base animation.
- The No accessory preview is now genuinely free of the pre-drawn sling bags used in the previous sweet-moment artwork.
- Replaced the old rectangular-looking preview costume overlays with shaped, character-fitted layers scoped to Character Studio:
  - Cozy scarf: curved neck wrap and hanging scarf tail.
  - Garden apron: shaped apron silhouette, bib and pocket.
  - Celebration: flared pastel tunic with decorative details.
  - Holiday sweater: shaped sweater silhouette, sleeves, collar and knit-like stripe pattern.
- Bubu and Dudu retain separate outfit and accessory selections.
- Added a subtle focus ring around the currently selected character.
- Improved flower crown, ribbon, backpack and star-pin positions on the clean base artwork.
- Improved mobile preview sizing, card spacing, scroll margin and bottom safe-area padding.
- Preview Mode remains temporary and does not save preview selections or change quest progress.
- Existing saved outfits, unlock rules, seasonal theme, homepage and garden functionality remain.
- Existing local data, privacy PIN, Memories, Finance, Calendar and Supabase Cloud Sync remain unchanged.

ARTWORK SCOPE
- The clean bag-free base is used in Character Studio preview. Existing homepage walking and garden activity animations are retained; they still use their original artwork and may contain their own built-in props.
- Costume layers are CSS/vector-style overlays rather than newly redrawn frame-by-frame GIF costumes. The new silhouettes are tuned for the clean Character Studio base.
- Real iPhone/Android rendering is still required to verify exact visual fit on the deployed website.

VALIDATION
- app.js and sw.js Node syntax checks.
- Preview-mode isolation checks.
- Character Studio base asset existence.
- Asset references and service-worker cache entries checked against package contents.
- ZIP integrity checks.

DEPLOYMENT
- For an existing V3.1.1.1 website, replace index.html, app.js, style.css, sw.js and manifest.json from the update ZIP.
- Keep the existing assets folder and all other files.
- Commit to GitHub Pages, wait for deployment, then hard-refresh the website.
