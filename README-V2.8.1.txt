AlphaLifaLouge V2.8.1 - Fixed transparent animation format

V2.8.0's animated GIF exports had a broken palette: opaque character pixels decoded as black in several previewers.
V2.8.1 replaces those four idle/reaction animations with animated WebP, which supports full alpha transparency and avoids indexed GIF palette transparency problems.
- Morning, afternoon, evening idle loops and tap reaction are animated WebP.
- Generated from the site's existing transparent phone-idle.webp character artwork.
- Verified decoded alpha channel contains transparent and opaque pixels.
- JavaScript and service worker now reference and precache the animated WebP files.
- Cache version bumped to alpha-garden-clean-281.
- Walking route, backgrounds, signboard and other pages retained.
