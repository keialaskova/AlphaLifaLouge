AlphaLifaLouge V2.5.4 - Character asset path correction

This build fixes missing Bubu and Dudu images in the supplied V2.5.3 project.

Root cause:
- The project contains assets/characters/*.webp files.
- app.js and the service worker were requesting *.gif files that do not exist.

Changes:
- Character loading now requests the actual .webp files.
- Service worker precaches the actual .webp character assets.
- Cache version and static asset query strings are updated to v254.
- Existing page layout, data keys, feature navigation and garden assets are preserved.

Deploy the complete extracted project, including assets/characters/.
