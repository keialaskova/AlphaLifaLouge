AlphaLifaLounge V3.0.5 - Advanced Finance

Finance upgrades:
- Multiple named bank accounts and e-wallets can be added (examples: BDO, BPI, GCash, Maya).
- Custom accounts store a type (Bank or E-wallet) and an opening balance.
- Custom accounts are available as payment methods and transfer source/destination options.
- Starting balances can be edited for all default and custom accounts.
- Transfer entries accept an optional transfer fee.
- Transfer principal is moved from source to destination; transfer fee is deducted from source.
- Transfer fees are counted as Bank fees expenses and included in monthly budgets, spending breakdowns and net cash flow.
- Transfers themselves remain excluded from income and expense totals.
- Account reconciliation compares calculated balances with actual balances entered by the user. It records the comparison and difference but does not silently alter the ledger.
- Monthly statement CSV includes income, expenses, net cash flow, transfers, transfer fees, account balances and transaction details.
- Existing transfer entries without a fee continue to work as zero-fee transfers.
- Backup validation supports custom account names, opening balances, transfer fees and reconciliation records.

Important:
- These are manual tracking accounts. No live bank, GCash, Maya or other provider connection is made.
- Record the real transaction after completing it in the bank/e-wallet app.
- The finance ledger does not send money or initiate payments.
- Account balances are only as accurate as the user's opening balances and recorded transactions.
- A reconciliation does not change the ledger; use the recorded difference to investigate missing entries.

Validation performed:
- app.js and sw.js syntax checks pass.
- Transfer principal, transfer fee, income, expense and custom-account balance calculations passed an isolated Node test.
- Backup validation accepts a valid custom-account transfer and rejects a transfer to an unknown account.
- Finance UI hooks for custom accounts, transfer fees, reconciliation and CSV statements are present.
- Existing asset and service-worker cache checks are retained.
- ZIP integrity checks pass.
- Real browser and mobile Safari visual testing remains pending.

Deployment:
- For an existing V3.0.4 website, replace index.html, app.js, style.css, sw.js and manifest.json from the update ZIP.
- Keep the existing assets folder and other files.
- Commit to GitHub Pages and hard-refresh after deployment.
