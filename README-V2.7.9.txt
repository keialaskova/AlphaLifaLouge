AlphaLifaLouge V2.7.9 - Real animated idle states

Fix:
V2.7.8 switched from the walking GIF to static phone-idle.webp / desktop-idle.webp after the walk. This made Bubu and Dudu stop moving.

V2.7.9 behavior:
- Walking still uses the existing walking animation and path.
- At the end of the walk, the app now switches to animated GIFs, not static WebP images.
- Morning idle rotates through greeting_wave, standing_smile, and holding_hands.
- Afternoon idle rotates through holding_hands, strawberry_picking, gardening_together, and standing_smile.
- Evening idle rotates through reading_cozy, reading_garden, and sleeping_together_original.
- The next idle scene changes every 6.5-10 seconds.
- Tapping Bubu and Dudu plays goal_celebration.gif, then resumes the idle rotation.
- Added a slower evening breathing motion.
- Updated service-worker cache to alpha-garden-clean-279.

All existing GIFs remain separate assets. No original artwork was replaced.
