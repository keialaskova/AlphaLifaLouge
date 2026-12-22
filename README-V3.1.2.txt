AlphaLifaLounge V3.1.2 — Smart Finance Dashboard

INSTALLATION (UPDATE ONLY; BASE VERSION V3.1.1.5)
1. Export a backup in the current app before updating.
2. Extract this ZIP and upload its files into the same existing GitHub Pages repository root.
3. Replace matching index.html, app.js, style.css, sw.js and manifest.json. Keep all existing assets and other files.
4. Commit, wait for deployment, and reload the website. If the old view remains, refresh/reopen after the service worker updates. Do not clear app storage.

FINANCE
- Overview: recorded wallet balances; current-month income/expenses; Income, Expense, Transfer and Coins shortcuts; wallet cards; monthly budget; recent transactions.
- Wallets: existing Cash, Bank, E-wallet and custom accounts; coin counter, opening balances, reconciliation; wallet-specific transaction history; links to existing Savings and Debt Tracker pages.
- History: month/all-date filters, account/type filters, live text search, edit and delete, add transaction shortcuts.
- Reports: month navigation, monthly/all-time net, spending by category charts, budget editor, existing CSV statement, savings/debt shortcuts.
- Separate transaction editor retains existing validation, categories, transfer fees and exact centavo calculations. Coins are not a separate account.
- Existing wood signs, garden assets, animated character art, and pause/reduced-motion support remain. Sticky top navigation and fixed bottom tabs.
- Overview uses actual recorded wallet totals, not the illustrative design balances. Records and settings use the same storage and backup formats. No new data migration or reset.
- CSS uses existing assets and text/emoji icons, rather than baking preview artwork into a nonfunctional page.

VALIDATION
Node syntax checks for app.js and sw.js; simulated desktop/mobile DOM checks of navigation, coin calculator, starting balances, transactions, transfers, fee calculations, search, filter, edit/delete, budget, custom account, reconciliation, backup validation, persistence, existing records and all main route smoke checks. Actual browser rendering/device verification was unavailable in the execution environment.
