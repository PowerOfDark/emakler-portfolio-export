'use strict';

const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

async function runScenario(mode) {
  const listeners = {};
  const calls = [];
  const messages = [];
  let currentAccount = 'EMA';

  class MockXHR {
    open() {}
    setRequestHeader() {}
    addEventListener() {}
  }

  const location = {
    origin: 'https://emakler.mbank.pl',
    href: 'https://emakler.mbank.pl/',
  };

  const window = {
    addEventListener(type, fn) {
      listeners[type] = fn;
    },
    postMessage(data) {
      messages.push(data);
    },
  };

  const mockFetch = async (url, opts = {}) => {
    const isJson = opts.body && opts.headers['Content-Type'].startsWith('application/json');
    const body = isJson ? JSON.parse(opts.body) : opts.body;
    calls.push({ url, opts, body });

    let payload = {};
    if (url.endsWith('GetDiAccounts')) {
      payload = [
        { accountType: 'EMA', isActive: true, accountName: 'private' },
        { accountType: 'IKE', isActive: false },
      ];
    } else if (url.endsWith('ChangeActiveAccount')) {
      if (mode === 'fatal' && body.type === 'IKE') {
        return { ok: false, status: 500, headers: new Headers(), text: async () => '' };
      }
      currentAccount = body.type;
    } else if (url.endsWith('GetCurrencyRates')) {
      payload = { currencyRates: [] };
    } else if (url.endsWith('GetAccountFinancialState')) {
      payload = {
        accountType: currentAccount,
        finanseRazem: 10,
        nrRachunkuBankowegoDoWplaty: 'PL12345678901234567890123456',
      };
    } else if (url.endsWith('GetInstruments')) {
      payload = { rows: [] };
    } else if (url.includes('GetHistory') || url.endsWith('GetFinancialHistory')) {
      payload = { rows: [], paggingInfo: { cIsMore: 'N' } };
    } else if (url.includes('GetCurrent')) {
      payload = { rows: [] };
    }

    if (mode === 'partial' && currentAccount === 'IKE' && url.endsWith('GetInstruments')) {
      return { ok: false, status: 500, headers: new Headers(), text: async () => '' };
    }

    return {
      ok: true,
      status: 200,
      headers: new Headers(),
      text: async () => ")]}',\n" + JSON.stringify(payload),
    };
  };

  window.fetch = mockFetch;

  const context = {
    window,
    XMLHttpRequest: MockXHR,
    document: { cookie: 'XSRF-TOKEN=secret%2Btoken' },
    location,
    URL,
    Headers,
    Request,
    console,
    Date,
    Promise,
    setTimeout,
  };

  const injectSource = fs.readFileSync(
    require.resolve('../extension/src/inject.js'),
    'utf8'
  );
  vm.runInNewContext(injectSource, context);

  await listeners.message({
    source: window,
    origin: location.origin,
    data: { __emaklerExport: true, cmd: 'SWEEP_ALL', lookbackDays: 365 },
  });

  assert.deepStrictEqual(
    calls
      .filter((c) => c.url.endsWith('ChangeActiveAccount'))
      .map((c) => c.body.type),
    ['EMA', 'IKE', 'EMA']
  );
  assert.equal(currentAccount, 'EMA');

  const expectedType = mode === 'fatal' ? 'SWEEP_ERROR' : 'SWEEP_RESULT';
  assert(messages.some((m) => m.type === expectedType));

  if (mode === 'partial') {
    const res = messages.find((m) => m.type === 'SWEEP_RESULT');
    assert(
      Array.isArray(res.payload.data.IKE.warnings) &&
        res.payload.data.IKE.warnings.length === 1
    );
  }

  const serialized = JSON.stringify(messages);
  assert(!serialized.includes('secret+token'));
  assert(!serialized.includes('PL123456789'));
  assert(!serialized.includes('private'));

  const tokenCalls = calls.filter((c) => c.url === '/api/token');
  assert.equal(tokenCalls.length, mode === 'fatal' ? 2 : 3);
  assert(
    tokenCalls.every(
      (c) =>
        !('X-Build-Number' in c.opts.headers) &&
        c.opts.headers['X-XSRF-TOKEN'] === 'secret+token' &&
        c.opts.credentials === 'include'
    )
  );
}

(async () => {
  await runScenario('ok');
  await runScenario('partial');
  await runScenario('fatal');
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
