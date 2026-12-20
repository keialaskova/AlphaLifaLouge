AlphaLifaLounge V3.0.2 — Finance Account Transfers

Finance now supports Income, Expense and Transfer.
- Record transfers between Cash, Bank and E-wallet in either direction.
- Starting balances are optional. Enter the amounts held before your first
  recorded transaction in each account (not amounts already logged as income).
- Account balances reflect all recorded dates, starting balances, income,
  expenses, and transfers. Card/Other and unassigned legacy entries are
  excluded from these three balances. A negative recorded balance may
  indicate missing transactions or a starting balance.
- Transfers do not alter income, spending, monthly budgets or net cash flow.
- Edit/delete a transfer in Transaction history; balances recalculate.
- This is a personal record keeper, not a bank or e-wallet integration.
  Record transfer fees separately as Expenses.
- Existing records, logo, assets, navigation and local storage key are kept.
- Backup validation accepts the new fields and rejects invalid transfers.

Install: back up app data in Settings before updating. Extract the complete
website archive and overwrite its files in the existing GitHub Pages root.
Do not clear website storage. Allow GitHub Pages to redeploy, then refresh.
Browser/PWA cache version is updated to 3.0.2.

Verification: JavaScript syntax and simulated desktop/mobile functional tests
for transfers, edit/delete, account balances, persistence and backup validation.
Actual browser rendering and iOS Safari were not verified in this environment.
