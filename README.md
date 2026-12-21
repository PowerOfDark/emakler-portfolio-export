# eMakler Portfolio Export

A zero-dependency, strictly local Chrome MV3 extension that exports your **mBank eMakler** (`EMA`, `IKE`, and `IKZE`) portfolio, balances, IKE/IKZE annual contribution limits, FX rates, and multi-year transaction/cash/order history in **one click**.

> **Unofficial community tool.** Not affiliated with or endorsed by mBank S.A. All processing stays 100% inside your browser — zero external servers, zero analytics, zero npm dependencies.

## What It Exports

With one click on **Capture & Export All**, the extension sweeps your signed-in eMakler accounts (`EMA`, `IKE`, `IKZE`) via mBank's own same-origin JSON endpoints, restores your originally active account automatically, and downloads `emakler-portfolio-<timestamp>.json` (`schema: "emakler-portfolio-export/v1"`):

- **Open positions** — symbol, ISIN, exchange, quantity, blocked quantity, live price, average price (native & PLN), FX rate, PLN & native market value, unrealized P&L (PLN & %)
- **Balances & IKE/IKZE limits** — available cash, total cash (`finanseRazem`), brokerage balance (`biezaceSaldo`), blocked funds, and remaining annual IKE/IKZE contribution limit (`ikeIkzeLimit`)
- **Transactions** — 12-month or 5-year paginated trade history (`BUY`/`SELL`, price, value, commission, clearing note, timestamp) plus intraday fills
- **Financial history** — 12-month or 5-year paginated cash operations (signed amounts, operation type/subtype, descriptions with 26-digit IBANs filtered out)
- **Orders** — historical and active orders
- **FX rates** — mBank's current currency rate table
- **CSV exports** — one-click CSV buttons for Positions, Transactions, Financial History, and Orders

## Security & Privacy

- **Strict origin scope:** Runs **only** on `https://emakler.mbank.pl/*` — never touches `online.mbank.pl` retail banking or any other site.
- **Minimal permissions:** `["storage"]` only (no `cookies`, `tabs`, `webRequest`, or host permissions).
- **Zero external traffic:** Every request goes strictly to `https://emakler.mbank.pl/api/*` using your active browser session.
- **No secrets or PII stored/exported:** Cookies, `X-XSRF-TOKEN`, build numbers, Statica tokens, `GetUserContext` (client name), account numbers, and bank deposit IBANs are never persisted or exported.

See [PRIVACY.md](PRIVACY.md) for full details.

## Install (Unpacked)

1. Clone this repository:
   ```bash
   git clone https://github.com/PowerOfDark/emakler-portfolio-export.git
   ```
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select the `extension/` folder.
3. Log in to `https://emakler.mbank.pl/v3/desktop`.
4. Click the extension icon, choose your lookback window (`12 months` or `5 years`), and click **Capture & Export All**.

## Development & Tests

Zero dependencies — requires only Node.js (v18+):

```bash
node scripts/generate-icons.js   # regenerate extension/icons/icon{16,48,128}.png
node test/run.js                 # unit, CSV, manifest security, and sweep/restore tests
```

## License

MIT — see [LICENSE](LICENSE).
