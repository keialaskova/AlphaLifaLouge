AlphaLifaLounge V3.0.8 - Memories & Life Recap

Memories page additions:
- Annual Life Recap with a year selector.
- Summary counts for dated memories, attached photos, completed tasks, calendar events, mood check-ins and active routine days.
- 12-month activity strip showing the distribution of saved moments.
- Photo Memories gallery for up to 60 most recent dated memory photos in the selected year.
- On This Day throwback from a previous year when a saved memory matches today's month and day.
- Dated timeline combining saved Memories, Calendar events (including recurring occurrences), completed Tasks and Mood check-ins.
- Timeline shows up to 40 recent moments; the CSV export includes the full timeline.
- Downloadable annual Life Recap CSV.
- Existing Add Memory, photo compression, edit, delete, filters, categories and saved entries are retained.
- Recap is read-only and does not create or modify original records.
- Entries without valid dates are excluded from yearly recap instead of assigned guessed dates.
- Photo data remains stored locally in the existing Memories records and included in existing app backup/restore.

Privacy and performance:
- No cloud upload or external photo sharing is introduced.
- Calendar recurring occurrences are capped at 1,500 per annual recap to keep the page responsive.
- Photo gallery shows at most 60 thumbnails; timeline shows at most 40 items.
- Existing photo compression limit remains unchanged.

Validation:
- app.js and sw.js Node syntax checks pass.
- Recap aggregation tested with dated/undated memories, photos, yearly calendar events, one-time events, completed tasks, mood check-ins and routine days.
- 112 existing asset references and 107 service-worker cache entries are checked against package contents.
- ZIP integrity checks pass.
- Actual iPhone/Android Safari rendering and CSV download testing remains pending.

Deployment:
- For an existing V3.0.7 website, replace index.html, app.js, style.css, sw.js and manifest.json from the update ZIP.
- Keep the existing assets folder and all other files.
- Commit to GitHub Pages, wait for deployment, then hard-refresh the website.
