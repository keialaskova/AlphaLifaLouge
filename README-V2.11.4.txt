AlphaLifaLounge V2.11.4 — Smart Synchronization
Cumulative update for V2.11.0 complete website or later.

Extract this ZIP and replace index.html, app.js, style.css and sw.js in the
existing GitHub Pages repository root. Keep assets, manifest and all other
existing files. Once deployed, refresh the website. Do not clear browser data.

New:
- My Day has a connected, compact Today’s agenda; expand to see the full list.
  It displays scheduled tasks, plans, habits, goal deadlines, recurring
  activities, personal events, holidays, debt due dates and savings targets.
  Undated and unfinished overdue tasks/plans/targets appear in today's agenda.
- Next seven days: shows pending tasks, plans and goal/payment/savings target
  deadlines. Direct links open the existing relevant records/pages.
- Planner and Calendar use the same derived dated record view; habit history,
  recurring activity instances, goal milestones and garden rewards retain
  their existing rules.
- Calendar filters: all entries, holidays, personal events, activities,
  deadlines. National holiday list remains available independently.
- Complete/reopen tasks, plans, eligible goals, scheduled activity instances,
  and today's habits from the shared views. Edits/deletes reflect immediately
  because records are never duplicated. Goals with unfinished milestones
  still require those milestones to be completed first.
- Finance, Savings and Debt Tracker keep separate ledgers; no financial
  transactions are created automatically. Existing Focus, wellness/journal
  mood and garden connections are preserved.
- No cloud account or cross-device syncing; this is same-browser, cross-page
  synchronization. Existing data storage keys, artwork, animations and
  previous alignment fixes are retained.

Tests: JavaScript syntax, simulated mobile/desktop regression suite and new
cross-page tests passed: completion, reopen, recurrence date independence,
goal milestone gating, calendar filter, navigation, editing, deletion,
reload persistence and no duplicate records or task seed rewards. Actual
device/browser visual rendering was not available for testing.
