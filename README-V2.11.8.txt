AlphaLifaLouge V2.11.8 - Personalization & Customization

New Settings options:
- Garden accent themes: Spring (default), Lavender, Sunset, Mint.
- Text size: Comfortable (default), Large, Compact.
- Reduce decorative interface motion: reduces CSS transitions/animations; animated GIF artwork may continue.
- My Day dashboard widget visibility: Daily routine, Today's goals, My progress, Today's agenda, Bubu and Dudu picnic.
- Preferences are saved in the existing local AlphaLifaLounge data store and included in backup/restore.

Implementation:
- Preferences apply across internal pages on every render.
- Dashboard widget visibility hides sections without deleting their saved data.
- Existing homepage scene and character artwork are preserved.
- Service worker cache bumped to alpha-garden-clean-2118.
- Existing application records and assets are retained.

Validation:
- Node syntax checks pass for app.js and sw.js.
- Settings controls and widget preference bindings are present.
- Theme selectors and responsive settings layout are included.
- Real-device visual testing remains necessary.
