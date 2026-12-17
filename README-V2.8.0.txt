AlphaLifaLouge V2.8.0 - Transparent character idle animations

Fixes the previous idle animation issue:
- The previous release switched to background-containing activity GIFs, which looked like separate rectangular scenes.
- This release uses transparent GIFs generated from the existing site character artwork (phone-idle.webp), preserving the current character design and accessories.
- Morning: gentle bounce/stretch loop.
- Afternoon: gentle side-to-side sway and small bob.
- Evening: slow breathing and affectionate lean.
- Tap reaction: short happy bounce with a floating pink heart.
- All four GIFs use transparent backgrounds and are pre-cached by the service worker.
- Walking path and all non-home pages are preserved.
- Updated service-worker cache name to alpha-garden-clean-280.

Animations are intentionally subtle and keep the character pair's feet near the same baseline. They are composited over the existing garden, with no embedded scene backgrounds.
