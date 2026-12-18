AlphaLifaLouge V2.11.9 - Data Protection & Offline Experience

Data protection:
- Keeps the existing primary localStorage database key alpha-garden.
- Successful saves attempt a bounded rolling automatic snapshot under alpha-garden-auto-backup.
- Automatic snapshots are refreshed only when serialized app data is <= 700 KB; if data is larger or storage is full, the previous snapshot remains and manual export is recommended.
- Settings > Your data & offline access shows approximate app data size, browser storage estimate when supported, connection state, cached Bible chapter count, and last automatic snapshot time.
- Restore last automatic backup validates the snapshot and asks for confirmation before replacing current data.
- Existing Export backup and Restore backup remain available.
- Settings offers a user-initiated request for persistent browser storage where supported.
- Existing database schema and records are preserved.

Offline behavior:
- Service worker cache version alpha-garden-clean-2119.
- App shell, scripts, styles and 105 listed local files are precached; all listed local assets exist in this package.
- Navigation falls back to cached index.html when offline.
- Bible chapters already opened are stored in the existing local Bible cache (up to its configured 40-chapter limit); uncached chapters need internet.
- Browser storage is local to this device/browser; this does not provide cloud or cross-device synchronization.

Validation:
- Node syntax checks pass for app.js and sw.js.
- Automatic backup, restore validation, storage status and persistent-storage request controls are present.
- Service-worker precache list checked against package assets (0 missing).
- ZIP integrity checks pass.
- Actual iPhone/Android offline and storage-quota testing remains necessary.
