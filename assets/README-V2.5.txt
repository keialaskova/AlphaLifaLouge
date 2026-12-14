AlphaLifaLouge V2.5 update

This is an OVERLAY update for the V2.4 project.

Replace these files in your existing project root:
- index.html
- style.css
- app.js
- sw.js

Copy the included assets/characters/*.gif files into your existing assets/characters/ folder (create the folder if needed).

IMPORTANT:
- Keep your existing assets folder, manifest.json, garden background images, icons, and PWA files. They are not replaced by this overlay.
- The three primary destinations are My Day, My Garden, and Journal.
- Time In and Time Out are grouped together in Daily Check-In.
- Finance remains available inside My Day; Bible, prayers, and memories remain available inside Journal.
- The original GIFs are individual files and are used for the home daily-mode scenes and page reactions.
- Existing localStorage key alpha-garden is retained so previously saved data remains available.

After replacing the files, close/reopen or refresh the app. If the old version remains cached, clear the site's cached data once or reload after the service worker updates.


V2.5.1 navigation correction:
- Removed the permanent desktop sidebar and mobile bottom navigation.
- The homepage is the only place with the three primary destination cards: My Day, My Garden, Journal.
- Removed the Daily Check-In shortcut from the homepage. Time In and Time Out are only inside My Day.
- Added a Back to Home control to each destination and subpage.
- Kept the existing localStorage key and feature groupings.
