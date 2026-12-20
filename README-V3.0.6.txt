AlphaLifaLounge V3.0.6 - Smart Calendar

Calendar improvements:
- Month and Week views with previous/next navigation and selected-day agenda.
- Philippine nationwide holiday dates remain available from the app's official hard-coded year data where provided; other years use the existing online holiday feed and are labelled provisional/unverified.
- Personal events support Once, Daily, Weekly, Monthly and Yearly recurrence.
- Optional recurrence end date.
- Birthday and Anniversary event types; choosing either on a new event defaults recurrence to Yearly.
- Existing repeatYearly events remain compatible.
- Import .ics calendar files (up to 2 MB and 500 events per file).
- Export personal calendar events and Philippine holidays for the selected year as .ics.
- Imported event UID is retained for duplicate detection on subsequent imports.
- Common iCalendar RRULE frequencies DAILY, WEEKLY, MONTHLY and YEARLY are supported; advanced rules such as BYDAY/BYMONTHDAY, EXDATE, multiple attendees and alarms are not fully imported.
- Imported event dates/times, title, description, category and recurrence end date are retained where supported.
- Existing calendar entries and other app data are preserved.

Philippine holidays:
- Existing 2026 and 2027 national holiday data remain.
- Other years may be retrieved through the existing online Nager.Date holiday feed.
- Third-party dates are labelled provisional; verify official proclamations, especially movable Eid holidays. Local city/provincial holidays may not be included.

Validation:
- app.js and sw.js Node syntax checks pass.
- Recurrence logic tested for yearly, weekly, monthly and recurrence end date.
- ICS import tested for all-day event, escaped summary, birthday category, yearly RRULE and description.
- ICS export tested for event summaries, timed events, yearly RRULE and Philippine holiday export.
- Local asset and service-worker cache references checked against package contents.
- ZIP integrity checks pass.
- Actual iPhone/Android browser and external calendar app testing remains pending.

Deployment:
- For an existing V3.0.5.1 site, replace index.html, app.js, style.css, sw.js and manifest.json from the update ZIP.
- Keep the existing assets folder and all other files.
- Commit to GitHub Pages and hard-refresh after deployment.
