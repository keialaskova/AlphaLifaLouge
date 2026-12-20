AlphaLifaLounge V3.0.5.1 - Mobile Homepage Signboard Restoration

Fix:
- Restored the real DOM wooden signboard as a visible mobile navigation panel.
- Signboard contains the AlphaLifaLounge title, live date/time, and all three destinations: My Day, My Garden and My Journal.
- Bell and Settings controls are positioned at the upper left/right edges of the signboard.
- Navigation buttons are visible, labeled and tappable instead of transparent hotspots over an expected background sign.
- Personalized greeting remains above Bubu and Dudu.
- Existing time-aware garden backgrounds (Early Morning, Morning, Afternoon, Evening) remain in place.
- Existing character walking/idle animations, logo, and all non-home pages are retained.
- Signboard adapts to narrow portrait screens with a compact layout.

Validation:
- app.js and sw.js Node syntax checks pass.
- Static checks confirm all three navigation labels, date/time element, bell/settings controls and responsive signboard rules.
- All local asset references and service-worker precache entries are checked against included files.
- ZIP integrity checks pass.
- Browser visual testing on actual iPhone Safari remains necessary.

Deployment:
- For existing V3.0.5, replace index.html, app.js, style.css, sw.js and manifest.json from the update ZIP.
- Keep the existing assets folder.
- Commit to GitHub Pages, wait for deployment, then hard-refresh.
