AlphaLifaLouge V2.8.3 - User-provided transparent animation integration

Integrated the five user-provided animated transparent GIFs:
- reference-sweet-moment.gif
- reference-relaxed-idle.gif
- reference-playful-together.gif
- reference-happy-reaction.gif
- reference-affectionate-pose.gif

Use:
- Morning rotates through the site's transparent morning idle, relaxed idle, and sweet moment.
- Afternoon rotates through the site's transparent afternoon idle, playful together, and happy reaction.
- Evening rotates through the site's transparent evening idle, affectionate pose, and sweet moment.
- Tapping Bubu and Dudu plays the user-provided happy reaction.
- Idle scene changes use a short opacity fade and occur every 8-11 seconds.
- Fixed previous broken idle filename suffix: all idle image filenames are now explicit.
- Updated service-worker cache to alpha-garden-clean-283 and precaches all five new GIFs.
- Existing walk path, signboard, backgrounds, greeting and responsive layouts retained.

All five source GIFs were checked: each has 9 frames and a decoded alpha channel with transparent and opaque pixels.
