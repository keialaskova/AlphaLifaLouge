AlphaLifaLouge V2.5.3 - Character asset loading fix

This build fixes the broken Bubu and Dudu character images shown on Home, My Day, My Garden, and Journal.

Changes:
- Uses the actual individual GIF filenames included in assets/characters/.
- Adds a visible fallback illustration if a GIF cannot be loaded.
- Updates the service-worker cache version and precaches the actual GIF files.
- Adds the missing web app manifest referenced by index.html.
- Keeps the three main destinations: My Day, My Garden, Journal.
- Keeps Time In and Time Out inside My Day.

Deployment:
1. Extract the entire ZIP.
2. Upload/commit the complete contents to the GitHub Pages repository, preserving the assets/ folder structure.
3. Wait for Pages to finish deploying.
4. On the device, refresh the site. If an old version remains, clear the site's cached data/service worker or open it in a private tab once.

Do not upload only index.html/app.js/style.css. The assets/characters/*.gif files must also be published at the same relative paths.
