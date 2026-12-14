AlphaLifaLouge V2.5.1 - Homepage Navigation Correction

This update is based on the uploaded AlphaLifaLouge-V2.5-three-main-functions project.

Changes:
- Removed the desktop sidebar navigation from the HTML.
- Removed the mobile bottom navigation from the HTML.
- Removed the homepage Daily Check-In strip. Time In and Time Out remain inside My Day.
- Kept exactly three homepage destinations: My Day, My Garden, and Journal.
- Placed the Bubu and Dudu character moment before the three destination cards.
- Added responsive layout overrides and updated cache-busting versions to 251.
- Preserved the existing localStorage key (alpha-garden) and existing feature code.

Deploy:
1. Extract this ZIP.
2. Upload/replace the project files in the GitHub Pages repository.
3. Commit and push the changes to the branch configured for GitHub Pages.
4. Reload the site with a hard refresh or clear the browser cache if the old layout remains.

Validation performed:
- node --check app.js passed.
- Confirmed index.html no longer contains the sidebar or bottom navigation elements.
- Confirmed app.js no longer generates sidebar/bottom navigation and no longer creates a homepage check-in strip.

Please test the live site in desktop and mobile browsers after deployment.
