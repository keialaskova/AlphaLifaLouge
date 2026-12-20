AlphaLifaLounge V3.0.4 - Living Homepage

Time-of-day behavior in Auto mode:
- Early Morning: 12:00 AM to 4:59 AM.
- Morning: 5:00 AM to 11:59 AM.
- Afternoon: 12:00 PM to 5:59 PM.
- Evening: 6:00 PM to 11:59 PM.
- Early Morning is also available as a manual Garden mode.
- Personalized greeting and Settings live preview use the same time boundaries.
- Updated Early Morning copy appears on Bubu and Dudu's greeting bubble and homepage subtitle.

Living scene improvements:
- Added a soft, animated time-of-day color wash over the existing cottage garden background.
- Early Morning idle sequence uses existing transparent character GIFs.
- Walking path uses smoothstep easing for gentler acceleration and deceleration.
- Added a brief landing/settling motion when Bubu and Dudu reach the signboard.
- Existing click-to-react, walking art, idle sequences, wooden signboard, date/time and reminder bell remain.
- No original character or background assets were removed or replaced.

Validation:
- app.js and sw.js Node syntax checks pass.
- Auto mode boundaries tested at 00:00, 04:00, 05:00, 11:00, 12:00, 17:00, 18:00 and 23:00.
- 111 local asset references resolve.
- All 107 service-worker cache entries resolve.
- Existing character GIF assets and background images are retained.
- ZIP integrity checks pass.
- Actual iPhone/Android browser visual and animation timing tests remain pending.

Deployment:
- Existing V3.0.3 installation: replace index.html, app.js, style.css, sw.js and manifest.json from the update ZIP.
- Keep the existing assets folder and all other files.
- Commit to GitHub Pages, wait for deployment, then hard refresh the website.
