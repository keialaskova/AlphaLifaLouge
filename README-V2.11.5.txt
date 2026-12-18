AlphaLifaLounge V2.11.5 — Bible and Spiritual Corner
Cumulative update for V2.11.0 complete website or later.

Extract this ZIP and replace index.html, app.js, style.css and sw.js in
the existing GitHub Pages repository root. Keep assets, manifest and all
other existing files. Once deployment finishes, refresh the website.
Do not clear browser data, which contains your records.

Open My Journal > Bible.
- Daily Scripture: a rotation of ten public-domain World English Bible
  verses, selected by the local date and available even offline.
- Bible reader: all 66 books of the Protestant canon, 1,189 chapter
  selections, previous/next navigation, remember last selected chapter,
  verse bookmarks and explicit mark/unmark chapter read.
- Full chapters are retrieved on demand in English from bible-api.com.
  Previously loaded chapters are kept in a bounded local cache (up to
  40 chapters and approximately 500 KB); uncached chapters need internet.
  Network failures show a retryable message. No reflection or prayer
  content is sent to the Bible service.
- Saved Verses: store verses locally, reopen their chapter or reflect.
- Prayer journal: add a personal prayer, mark answered or ongoing,
  and edit prayers; existing saved reflections, categories and filters
  remain intact. All new personal records are included in JSON backups.
  Cached chapter text is not part of the backup.
- Existing animations, artwork, sticky navigation, UI refinement and
  V2.11.4 cross-page synchronization are retained.

Scripture sources: World English Bible, public domain.
Daily selections: https://ebible.org/eng-web/ (Classic WEB) and
https://bible-api.com/data/web/JHN/3.
Reader: https://bible-api.com/ (WEB). No API key is required.

Tests: JavaScript syntax; existing simulated desktop and phone regression
suite; new Bible tests: 66 books/1,189 chapters, daily rotation, reader
using mocked API response, navigation selection, bookmark persistence,
read/unread, prayer status, legacy entries, backup validation, cached
chapter on reload, offline failure behavior. API response format and
book IDs verified against published endpoint. Live network calls from
this workspace timed out; physical device and live GitHub Pages behavior
were not tested.
