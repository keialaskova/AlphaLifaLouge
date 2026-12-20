AlphaLifaLounge V3.0.9 - Advanced Privacy & Security

App PIN:
- Optional 6-digit app PIN in Settings > Privacy & app lock.
- PIN is never stored in plain text.
- Uses Web Crypto PBKDF2-HMAC-SHA-256 with a random 16-byte salt and 150,000 iterations.
- Stores a salted hash in localStorage key alpha-garden-app-lock, separate from the app backup data.
- App requests the PIN on every new page load when enabled.
- Lock screen uses the existing AlphaLifaLounge app icon.
- Manual Lock now action.
- Automatic inactivity lock options: 1, 5, 10, 15 or 30 minutes.
- Five failed PIN attempts trigger a 30-second temporary wait in the current session.
- PIN can be updated or disabled from Settings while the app is unlocked.
- Full Reset All App Data clears the app-lock key because it uses the alpha-garden- namespace.
- PIN metadata is intentionally not included in JSON backups. Restoring app data on a different browser/device does not copy the PIN lock.

Private Memories:
- Memories editor includes a Private Memory checkbox.
- Private memories are separated into a Private Memories folder.
- Opening the folder requires re-entering the app PIN.
- New memories created from inside the private folder default to private.
- Private entries are hidden from the normal Memories list, photo gallery, annual recap, timeline and On This Day throwbacks.
- Private flag is included in normal app backups and validated on restore.
- Leaving Memories closes the private folder view.

Important security limitations:
- This is a casual-access app lock, not full data encryption.
- Existing app records and photos remain in browser localStorage and can be accessed by someone with browser developer tools, direct storage access, or the ability to modify the website files.
- The PIN does not encrypt exported JSON backups.
- Device biometrics/passkeys are not included in this release.
- Use the device screen lock and keep backups in a secure location.
- Web Crypto requires a supported secure context; use the HTTPS GitHub Pages site.

Validation:
- app.js and sw.js Node syntax checks pass.
- PIN creation, salted PBKDF2 hash, correct/incorrect verification, timeout update and disable tested in Node Web Crypto.
- Static checks confirm lock gate, inactivity timer, manual lock, private folder, private-memory backup validation and reset key namespace.
- 112 local asset references and 107 service-worker precache entries checked against included files.
- ZIP integrity checks pass.
- Real iPhone/Android Safari behavior and screen-reader interaction remain pending.

Deployment:
- For an existing V3.0.8 site, replace index.html, app.js, style.css, sw.js and manifest.json from the update ZIP.
- Keep the existing assets folder and other files.
- Commit to GitHub Pages and hard-refresh after deployment.
