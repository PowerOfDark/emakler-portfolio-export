# Privacy

All extension processing and storage is strictly local. The extension runs only on `https://emakler.mbank.pl/*` (never `online.mbank.pl`), uses only the `["storage"]` permission, sends zero analytics, and never contacts any third-party service.

During **Capture & Export All**, the extension temporarily switches between your eMakler accounts (`EMA`, `IKE`, `IKZE`) using your active same-origin browser session and restores your originally active account in a `finally` block.

The extension does **not** store or export cookies, XSRF tokens, build numbers, Statica tokens, `GetUserContext` (client name), bank deposit IBANs, account names, or account numbers. Session tokens and build numbers exist only in volatile in-page memory. Cash operation descriptions (`cTitle`) are filtered to drop any string containing a 26-digit IBAN.

Selected portfolio, transaction, order, and cash operation data is kept in `chrome.storage.local` until you click **Clear**. Exported JSON/CSV files contain sensitive financial data and are saved to your local browser download folder — protect or delete them as appropriate.
