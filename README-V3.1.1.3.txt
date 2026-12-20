AlphaLifaLounge V3.1.1.3 - My Day Rendering Hotfix

ROOT CAUSE
- The app's automatic time mode returns "Early Morning" between midnight and 4:59 AM.
- My Day only defines routine templates for Morning, Afternoon and Evening.
- renderMyDay previously used dayPhase || timeMode directly.
- When the user opened My Day during Early Morning, routineTemplates["Early Morning"] was undefined and .forEach caused a runtime error before the dashboard could be appended.
- The result was an empty content area showing only the green meadow background.

FIX
- My Day now normalizes Early Morning to the Morning routine.
- Unsupported or stale dayPhase values safely fall back to Morning.
- The normalized phase is stored in dayPhase so the rest of the dashboard and Everyday Tools use a valid phase.
- Morning, Afternoon and Evening selections remain unchanged.
- No saved tasks, routines, goals, attendance, reminders, garden progress, finance records, memories, or cloud-sync data are modified.

DEPLOYMENT
- For an existing V3.1.1.2 website, replace index.html, app.js, style.css, sw.js and manifest.json.
- Keep the existing assets folder and all other files.
- Commit to GitHub Pages, wait for deployment, then hard-refresh the website.
- The fix is especially relevant when the device clock is between 12:00 AM and 4:59 AM.

VALIDATION
- JavaScript syntax check.
- Phase normalization checks for Early Morning, Morning, Afternoon, Evening and invalid/stale values.
- Existing asset references and service-worker cache entries checked against package contents.
- ZIP integrity checks.
- Actual deployed browser verification remains necessary.
