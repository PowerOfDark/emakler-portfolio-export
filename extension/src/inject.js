(() => {
  'use strict';

  let xsrf = '';
  let build = '';
  let sweeping = false;

  const nativeFetch = window.fetch;
  const IBAN_RE = /(?:[A-Z]{2}\s*)?(?:\d\s*){26}/i;
  const XSSI_RE = /^\)\]\}',?\s*/;

  const ALLOWED_FIELDS = {
    accounts: [
      'accountType',
      'isActive',
      'promakStatus',
      'isIkeIkzeTransferCompleted',
    ],
    financial: [
      'srodkiDostepne',
      'finanseRazem',
      'biezaceSaldo',
      'biezaceSaldoTrans',
      'podstawowe',
      'blokowane',
      'naleznosciWolne',
      'naleznosciOgolem',
      'depozytZabezpieczajacy',
      'depozytWGotowce',
      'depozytDoUzupelnienia',
      'currencyDM',
      'accountType',
      'ikeIkzeLimit',
    ],
    limit: ['pozostaloDoWplaty', 'limitRok'],
    position: [
      'typ',
      'type',
      'walor',
      'liczba',
      'blokady',
      'price',
      'waluta',
      'avgPrice',
      'zs',
      'zsp',
      'value',
      'isin',
      'stockMarket',
      'dateOfQuotation',
      'avgPricePln',
      'currencyRate',
      'originalCurrencyValuation',
      'displayStockMarket',
      'thematicName',
    ],
    transaction: [
      'cOrderId',
      'dSessionDate',
      'cClearingNote',
      'stockMarket',
      'stockMarketName',
      'cISINCode',
      'cKind',
      'cTimeStamp',
      'cName',
      'iQuantity',
      'mCommission',
      'cCommissionCurrency',
      'mValue',
      'cCurrency',
      'dPrice1',
      'dPrice1Currency',
    ],
    financialOp: [
      'dOperationDate',
      'mAmount',
      'cCurrency',
      'cTitle',
      'cOperationType',
      'cOperationSubType',
      'cOperationId',
      'cSettlementCharacter',
    ],
    order: [
      'cOrderID',
      'cDisposalID',
      'cTimestamp',
      'cISINCode',
      'cName',
      'cType',
      'cStatus',
      'dSessionDate',
      'dValidityDate',
      'iNumber',
      'iNumberAfterRed',
      'iNumberAccomplished',
      'mPriceLimit',
      'cPriceLimitOption',
      'cPWtype',
      'cCurrency',
      'cStockCurrency',
      'cStan',
      'stockMarketName',
      'stockMarket',
      'statusText',
      'typeText',
    ],
    rate: ['currency', 'rate', 'multiplier', 'date'],
  };

  const PASSIVE_PATHS = {
    '/api/Account/GetDiAccounts': 'accounts',
    '/api/Wallet/GetAccountFinancialState': 'financial',
    '/api/Wallet/GetInstruments': 'position',
    '/api/Wallet/GetCurrencyRates': 'rates',
  };

  function cookieToken() {
    for (const part of document.cookie.split(';')) {
      const sep = part.indexOf('=');
      if (sep < 0) continue;
      if (part.slice(0, sep).trim().toLowerCase() !== 'xsrf-token') continue;
      const raw = part.slice(sep + 1).trim();
      try {
        return decodeURIComponent(raw);
      } catch (_) {
        return raw;
      }
    }
    return '';
  }

  function pickSafe(obj, names) {
    const out = {};
    if (!obj || typeof obj !== 'object') return out;
    const activeCookie = cookieToken();

    for (const key of names) {
      const value = obj[key];
      if (typeof value === 'number' && Number.isFinite(value)) {
        out[key] = value;
      } else if (typeof value === 'boolean') {
        out[key] = value;
      } else if (
        typeof value === 'string' &&
        value.length <= 256 &&
        !IBAN_RE.test(value) &&
        (!xsrf || !value.includes(xsrf)) &&
        (!activeCookie || !value.includes(activeCookie)) &&
        (!build || !value.includes(build))
      ) {
        out[key] = value;
      }
    }
    return out;
  }

  function clean(kind, data) {
    if (kind === 'accounts') {
      const list = Array.isArray(data) ? data : [];
      return list.map((item) => pickSafe(item, ALLOWED_FIELDS.accounts));
    }
    if (kind === 'financial') {
      const out = pickSafe(data, ALLOWED_FIELDS.financial);
      if (data?.ikeIkzeLimit) {
        out.ikeIkzeLimit = pickSafe(data.ikeIkzeLimit, ALLOWED_FIELDS.limit);
      }
      return out;
    }
    if (kind === 'rates') {
      const list = Array.isArray(data?.currencyRates) ? data.currencyRates : [];
      return {
        currencyRates: list.map((item) => pickSafe(item, ALLOWED_FIELDS.rate)),
      };
    }
    const rows = Array.isArray(data?.rows) ? data.rows : [];
    return {
      rows: rows.map((item) => pickSafe(item, ALLOWED_FIELDS[kind])),
    };
  }

  function post(type, data) {
    window.postMessage({ __emaklerExport: true, type, ...data }, location.origin);
  }

  function emitPassive(path, data) {
    const kind = PASSIVE_PATHS[path];
    if (kind) {
      post('PASSIVE', { kind, payload: clean(kind, data) });
    }
  }

  function observeHeaders(headers) {
    try {
      new Headers(headers).forEach((value, key) => {
        const lower = key.toLowerCase();
        if (lower === 'x-xsrf-token') xsrf = value;
        if (lower === 'x-build-number') build = value;
      });
    } catch (_) {
      // ignore malformed headers
    }
  }

  // Passively observe XHR headers & responses
  const origSetHeader = XMLHttpRequest.prototype.setRequestHeader;
  XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
    const lower = String(name).toLowerCase();
    if (lower === 'x-xsrf-token') xsrf = String(value);
    if (lower === 'x-build-number') build = String(value);
    return origSetHeader.apply(this, arguments);
  };

  const origOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    this.addEventListener('load', () => {
      if (sweeping) return;
      try {
        const parsedUrl = new URL(url, location.href);
        if (
          parsedUrl.origin === location.origin &&
          (this.responseType === '' || this.responseType === 'text')
        ) {
          emitPassive(
            parsedUrl.pathname,
            JSON.parse(this.responseText.replace(XSSI_RE, ''))
          );
        }
      } catch (_) {
        // ignore non-JSON responses
      }
    });
    return origOpen.apply(this, arguments);
  };

  // Passively observe fetch headers & responses
  window.fetch = function (input, init) {
    try {
      if (input instanceof Request) observeHeaders(input.headers);
      if (init?.headers) observeHeaders(init.headers);
    } catch (_) {
      // ignore header inspection errors
    }

    const promise = nativeFetch.apply(this, arguments);
    promise
      .then((response) => {
        try {
          const rawUrl = response.url || (input instanceof Request ? input.url : input);
          const parsedUrl = new URL(rawUrl, location.href);
          if (
            !sweeping &&
            parsedUrl.origin === location.origin &&
            PASSIVE_PATHS[parsedUrl.pathname]
          ) {
            response
              .clone()
              .text()
              .then((text) => {
                try {
                  emitPassive(
                    parsedUrl.pathname,
                    JSON.parse(text.replace(XSSI_RE, ''))
                  );
                } catch (_) {
                  // ignore non-JSON responses
                }
              })
              .catch(() => {});
          }
        } catch (_) {
          // ignore URL parsing errors
        }
      })
      .catch(() => {});

    return promise;
  };

  async function apiRequest(path, body, isTokenEndpoint = false) {
    const token = cookieToken() || xsrf;
    const headers = {
      'Content-Type': isTokenEndpoint
        ? 'application/x-www-form-urlencoded'
        : 'application/json;charset=UTF-8',
      'Content-Language': 'pl',
    };
    if (token) headers['X-XSRF-TOKEN'] = token;
    if (!isTokenEndpoint) headers['X-Build-Number'] = build || '26.7.59';

    const options = {
      method: body === undefined ? 'GET' : 'POST',
      credentials: 'include',
      headers,
    };
    if (body !== undefined) {
      options.body = isTokenEndpoint ? body : JSON.stringify(body);
    }

    const response = await nativeFetch(path, options);
    if (isTokenEndpoint) {
      const refreshed = cookieToken() || response.headers.get('x-xsrf-token');
      if (refreshed) xsrf = refreshed;
    }

    if (!response.ok) {
      throw new Error(`Request failed (${response.status}): ${path}`);
    }

    const text = await response.text();
    if (!text.trim()) return {};

    try {
      return JSON.parse(text.replace(XSSI_RE, ''));
    } catch (_) {
      if (isTokenEndpoint) return {};
      throw new Error(`Invalid response: ${path}`);
    }
  }

  async function switchAccount(accountType) {
    await apiRequest('/api/Account/ChangeActiveAccount', { type: accountType });
    await apiRequest(
      '/api/token',
      'grant_type=refresh_token&refresh_token=token&client_id=WallStreet',
      true
    );
  }

  function formatDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function buildPeriod(days) {
    const end = new Date();
    const start = new Date(end);
    start.setDate(start.getDate() - days);
    return {
      type: days === 365 ? 'LastTwelveMonths' : 'Custom',
      from: formatDate(start),
      to: `${formatDate(end)} 23:59:59`,
    };
  }

  async function fetchAllPages(path, body, kind) {
    let rows = [];
    for (let pageNumber = 0; pageNumber < 50; pageNumber++) {
      const response = await apiRequest(path, { ...body, pageNumber });
      rows = rows.concat(clean(kind, response).rows);

      const hasMore =
        response?.paggingInfo &&
        response.paggingInfo.cIsMore !== 'N' &&
        response.paggingInfo.cIsMore !== false &&
        Array.isArray(response.rows) &&
        response.rows.length > 0;

      if (!hasMore) return rows;
    }
    throw new Error(`History exceeds the 50-page safety limit: ${path}`);
  }

  async function sweepAllAccounts(days) {
    let originalAccount = null;
    let result = null;
    let failure = null;

    try {
      const accountsRaw = await apiRequest('/api/Account/GetDiAccounts', {});
      const accounts = clean('accounts', accountsRaw).filter((a) =>
        ['EMA', 'IKE', 'IKZE'].includes(a.accountType)
      );

      originalAccount = accounts.find((a) => a.isActive)?.accountType;
      if (!originalAccount) {
        throw new Error(
          'Cannot identify the originally active account; no accounts were switched.'
        );
      }

      const rates = clean(
        'rates',
        await apiRequest('/api/Wallet/GetCurrencyRates')
      );
      result = { accounts, rates, lookbackDays: days, data: {} };

      const period = buildPeriod(days);
      const txFilter = { period, isin: '', kind: null, stockMarket: 'ALL' };
      const cashFilter = { period, searchPhrase: null, selectedTags: [] };

      for (let i = 0; i < accounts.length; i++) {
        const type = accounts[i].accountType;
        post('SWEEP_PROGRESS', {
          accountType: type,
          index: i + 1,
          total: accounts.length,
          stage: 'Capturing',
        });

        await switchAccount(type);

        const settled = await Promise.allSettled([
          apiRequest('/api/Wallet/GetAccountFinancialState', {}),
          apiRequest('/api/Wallet/GetInstruments', {}),
          apiRequest('/api/CurrentOperations/GetCurrentTransactions', txFilter),
          apiRequest('/api/CurrentOperations/GetCurrentOrders', txFilter),
          fetchAllPages(
            '/api/CurrentOperations/GetHistoryTransactions',
            txFilter,
            'transaction'
          ),
          fetchAllPages(
            '/api/CurrentOperations/GetFinancialHistory',
            cashFilter,
            'financialOp'
          ),
          fetchAllPages(
            '/api/CurrentOperations/GetHistoryOrders',
            txFilter,
            'order'
          ),
        ]);

        const val = (idx, fallback) =>
          settled[idx].status === 'fulfilled' ? settled[idx].value : fallback;
        const warnings = settled
          .filter((item) => item.status === 'rejected')
          .map((item) => String(item.reason?.message || item.reason));

        const financial = val(0, null);
        const positions = val(1, { rows: [] });
        const currentTransactions = val(2, { rows: [] });
        const currentOrders = val(3, { rows: [] });
        const transactions = val(4, []);
        const financialHistory = val(5, []);
        const orders = val(6, []);

        if (positions && positions.isServiceAvailable === false) {
          warnings.push(`Instruments service unavailable for ${type}`);
        }

        result.data[type] = {
          financial: financial ? clean('financial', financial) : null,
          positions: clean('position', positions).rows,
          currentTransactions: clean('transaction', currentTransactions).rows,
          currentOrders: clean('order', currentOrders).rows,
          transactions,
          financialHistory,
          orders,
          ...(warnings.length ? { warnings } : {}),
        };
      }
    } catch (err) {
      failure = err;
    } finally {
      if (originalAccount) {
        post('SWEEP_PROGRESS', {
          accountType: originalAccount,
          stage: 'Restoring original account',
        });
        try {
          await switchAccount(originalAccount);
        } catch (_) {
          failure = new Error(
            (failure ? 'Capture failed; additionally, ' : '') +
              'failed to restore the original account. Please select it manually in eMakler.'
          );
        }
      }
    }

    if (failure) throw failure;
    return result;
  }

  window.addEventListener('message', async (event) => {
    if (
      event.source !== window ||
      event.origin !== location.origin ||
      event.data?.__emaklerExport !== true ||
      event.data.cmd !== 'SWEEP_ALL' ||
      sweeping
    ) {
      return;
    }

    sweeping = true;
    try {
      const lookbackDays = event.data.lookbackDays === 1825 ? 1825 : 365;
      const payload = await sweepAllAccounts(lookbackDays);
      post('SWEEP_RESULT', { payload });
    } catch (err) {
      post('SWEEP_ERROR', {
        message: String(err.message || 'Capture failed').slice(0, 300),
      });
    } finally {
      sweeping = false;
    }
  });
})();
