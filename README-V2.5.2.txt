AlphaLifaLouge V2.5.2 - Homepage character visibility fix

Changes:
- Removed the header search bar and its unused search results behavior.
- Made the homepage Bubu and Dudu GIF companion block explicitly visible and prominent.
- Kept exactly three homepage destinations: My Day, My Garden, Journal.
- Kept Time In and Time Out inside My Day only.
- Updated service worker cache version to force fresh assets after deployment.

Deploy: replace the existing GitHub Pages project files with these extracted files, commit/push, then refresh the site. If the browser still shows old assets, clear the site's cached data or unregister its service worker once, then reload.
