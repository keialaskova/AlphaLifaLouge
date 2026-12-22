AlphaLifaLounge V3.1.1.5 — Cash Coin Counter

Finance > Where my money is > Count coins
- Count PHP coins (20, 10, 5, 1 pesos and 25, 5, 1 centavos).
- Each denomination has a quantity and subtotal; the total uses exact integer centavos.
- Record received or spent opens a normal Income or Expense transaction in Cash. Review category and date before saving.
- Transfer coins opens a normal Cash-to-Bank transfer; select another destination if needed.
- Add to starting cash places the amount into the existing editable starting balance. Only use it for cash held before your first entry and not already counted.
- Counting coins or clearing the counter does not affect saved balances. There is no separate coin wallet or duplicate ledger. The transaction notes include the counted denominations; the count itself is temporary.
- Existing data, accounts, character assets and other pages are unchanged from V3.1.1.4.
- This is manual tracking, not a connection to a real bank or e-wallet.
- Service worker and script cache versions updated.

Deployment: Back up your app data first. Extract the complete website ZIP and replace the site files at the same GitHub Pages location. Do not reset your browser data. After GitHub Pages deploys, refresh.
Validation: JavaScript syntax checks; simulated desktop and mobile DOM tests of counts, fractional/negative/excessive input, opening cash, receiving, spending, transfers, persistence, backup validation and navigation. Physical browser layout was not tested because the browser executable was unavailable.
