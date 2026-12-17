AlphaLifaLouge V2.8.2 - Corrected transparent GIF palette

The supplied GIF previews showed black silhouettes because V2.8.0's GIF palette was all zero values. V2.8.1 used animated WebP, but some previewers did not reliably show animated WebP frames.

V2.8.2 returns to animated GIFs and fixes the palette:
- One shared 255-color palette is generated from the original transparent character artwork.
- Palette index 255 is reserved for transparency.
- Verified decoded GIFs contain 244-248 visible RGB colors, not all black.
- Verified alpha channel contains transparent and opaque pixels.
- Morning, afternoon, evening and tap-reaction GIFs are animated and pre-cached.
- App JavaScript references the GIF assets.
- Service worker cache bumped to alpha-garden-clean-282.
- Walking animation and existing website features retained.
