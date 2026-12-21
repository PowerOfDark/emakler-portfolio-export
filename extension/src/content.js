(() => {
  'use strict';

  const KEY = 'emaklerExport:state:v1';
  const M = window.EMAKLER_MAP;
  const ACCOUNT_TYPES = ['EMA', 'IKE', 'IKZE'];

  let queue = Promise.resolve();
  let activeAccount = null;
  let sweepPending = false;

  function update(mutator) {
    queue = queue
      .catch(() => {})
      .then(async () => {
        const stored = await chrome.storage.local.get(KEY);
        const state = stored[KEY] || {
          accounts: {},
          currencyRates: [],
          lookbackDays: 365,
        };
        mutator(state);
        await chrome.storage.local.set({ [KEY]: state });
      });
    return queue;
  }

  function ensureAccount(state, type) {
    if (!ACCOUNT_TYPES.includes(type)) return null;
    if (!state.accounts[type]) {
      state.accounts[type] = { meta: { accountType: type }, captured: {} };
    }
    return state.accounts[type];
  }

  function safeMeta(raw) {
    return M.mapAccountMeta({
      accountType: raw.accountType,
      isActive: raw.isActive,
      promakStatus: raw.promakStatus,
      isIkeIkzeTransferCompleted: raw.isIkeIkzeTransferCompleted,
    });
  }

  function applyAccountData(account, raw, type) {
    account.financialState = raw.financial ? M.mapFinancialState(raw.financial) : null;
    account.positions = (raw.positions || []).map((x) => M.mapPosition(x, type));
    account.transactions = (raw.transactions || []).map((x) =>
      M.mapTransaction(x, type)
    );
    account.financialHistory = (raw.financialHistory || []).map((x) =>
      M.mapFinancialOp(x, type)
    );
    account.orders = (raw.orders || []).map((x) => M.mapOrder(x, type));
    account.currentTransactions = (raw.currentTransactions || []).map((x) =>
      M.mapTransaction(x, type)
    );
    account.currentOrders = (raw.currentOrders || []).map((x) =>
      M.mapOrder(x, type)
    );
    account.captured = {
      pos: true,
      bal: Boolean(raw.financial),
      tx: true,
      cash: true,
      orders: true,
    };
    if (Array.isArray(raw.warnings) && raw.warnings.length > 0) {
      account.warnings = raw.warnings;
    }
  }

  window.addEventListener('message', (event) => {
    if (
      event.source !== window ||
      event.origin !== location.origin ||
      event.data?.__emaklerExport !== true
    ) {
      return;
    }

    const msg = event.data;

    if (msg.type === 'PASSIVE' && !sweepPending) {
      update((state) => {
        if (msg.kind === 'accounts' && Array.isArray(msg.payload)) {
          for (const raw of msg.payload) {
            const acct = ensureAccount(state, raw.accountType);
            if (!acct) continue;
            acct.meta = safeMeta(raw);
            if (raw.isActive) activeAccount = raw.accountType;
          }
          return;
        }

        if (msg.kind === 'rates') {
          state.currencyRates = M.mapCurrencyRates(msg.payload);
          return;
        }

        const type =
          msg.kind === 'financial' &&
          ACCOUNT_TYPES.includes(msg.payload?.accountType)
            ? msg.payload.accountType
            : activeAccount;
        const acct = ensureAccount(state, type);
        if (!acct) return;

        if (msg.kind === 'financial') {
          acct.financialState = M.mapFinancialState(msg.payload);
          acct.captured.bal = true;
          activeAccount = type;
        } else if (msg.kind === 'position') {
          const rows = Array.isArray(msg.payload?.rows) ? msg.payload.rows : [];
          acct.positions = rows.map((x) => M.mapPosition(x, type));
          acct.captured.pos = true;
        }
      });
      return;
    }

    if (msg.type === 'SWEEP_PROGRESS' && sweepPending) {
      update((state) => {
        state.status = 'sweeping';
        state.progress = {
          accountType: ACCOUNT_TYPES.includes(msg.accountType)
            ? msg.accountType
            : null,
          index: Number(msg.index) || null,
          total: Number(msg.total) || null,
          stage:
            msg.stage === 'Restoring original account'
              ? msg.stage
              : 'Capturing',
        };
      });
      return;
    }

    if (msg.type === 'SWEEP_RESULT' && sweepPending) {
      sweepPending = false;
      update((state) => {
        const payload = msg.payload || {};
        state.accounts = {};
        const accountsList = Array.isArray(payload.accounts)
          ? payload.accounts
          : [];
        for (const raw of accountsList) {
          const acct = ensureAccount(state, raw.accountType);
          if (!acct) continue;
          acct.meta = safeMeta(raw);
          if (raw.isActive) activeAccount = raw.accountType;
          if (payload.data?.[raw.accountType]) {
            applyAccountData(acct, payload.data[raw.accountType], raw.accountType);
          }
        }
        state.currencyRates = M.mapCurrencyRates(payload.rates);
        state.lookbackDays = payload.lookbackDays === 1825 ? 1825 : 365;
        state.status = 'ready';
        state.progress = null;
        state.completedAt = Date.now();
        delete state.error;
      });
      return;
    }

    if (msg.type === 'SWEEP_ERROR' && sweepPending) {
      sweepPending = false;
      update((state) => {
        state.status = 'error';
        state.progress = null;
        state.error =
          'Capture failed or the original account could not be restored. Check eMakler and try again.';
      });
    }
  });

  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id !== chrome.runtime.id) return;

    if (message.cmd === 'SWEEP_ALL') {
      if (sweepPending) {
        respond({ ok: false, error: 'A capture is already running.' });
        return;
      }

      sweepPending = true;
      update((state) => {
        state.status = 'sweeping';
        state.progress = { stage: 'Starting' };
        delete state.error;
      })
        .then(() => {
          window.postMessage(
            {
              __emaklerExport: true,
              cmd: 'SWEEP_ALL',
              lookbackDays: message.lookbackDays === 1825 ? 1825 : 365,
            },
            location.origin
          );
          respond({ ok: true });
        })
        .catch(() => {
          sweepPending = false;
          respond({ ok: false, error: 'Could not start capture.' });
        });
      return true;
    }

    if (message.cmd === 'CLEAR_DATA') {
      if (sweepPending) {
        respond({ ok: false, error: 'Wait for capture to finish before clearing.' });
        return;
      }
      queue = queue.catch(() => {}).then(() => chrome.storage.local.remove(KEY));
      queue.then(() => respond({ ok: true }));
      return true;
    }
  });
})();
