'use strict';

const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const M = require('../extension/src/mappers');
const E = require('../extension/src/export');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('✓', name);
  } catch (err) {
    failed++;
    console.error('✗', name, err.stack);
  }
}

test('XSSI variants and parse', () => {
  assert.equal(M.stripXssi(")]}'\n{\"a\":1}"), '{"a":1}');
  assert.deepEqual(M.parseJsonXssi(")]}',\n{\"a\":1}"), { a: 1 });
  assert.deepEqual(M.parseJsonXssi('{"x":2}'), { x: 2 });
});

test('financial allowlist and IBAN redaction', () => {
  const mapped = M.mapFinancialState({
    srodkiDostepne: 100,
    finanseRazem: 120,
    biezaceSaldo: 20,
    nrRachunkuBankowegoDoWplaty: 'PL123',
    powiazanyNumerRachunku: 'PL456',
    ikeIkzeLimit: { pozostaloDoWplaty: 33, limitRok: 2026 },
  });

  assert.equal(mapped.availableCash, 100);
  assert.equal(mapped.totalCash, 120);
  assert.equal(mapped.balance, 20);
  assert.equal(mapped.ikeIkzeLimit.remaining, 33);
  assert.equal(mapped.ikeIkzeLimit.year, 2026);
  assert(!JSON.stringify(mapped).includes('PL123'));
  assert(!JSON.stringify(mapped).includes('PL456'));
});

test('position mapping', () => {
  const pos = M.mapPosition(
    {
      walor: 'ABC',
      liczba: 2,
      value: 150,
      zs: 10,
      zsp: 5,
      waluta: 'USD',
      originalCurrencyValuation: 40,
    },
    'IKE'
  );

  assert.equal(pos.symbol, 'ABC');
  assert.equal(pos.qty, 2);
  assert.equal(pos.marketValuePln, 150);
  assert.equal(pos.unrealizedPnlPln, 10);
  assert.equal(pos.marketValueNative, 40);
  assert.equal(pos.accountType, 'IKE');
});

test('transactions sides and fields', () => {
  assert.equal(M.mapTransaction({ cKind: 'K', iQuantity: 3 }, 'EMA').side, 'BUY');
  assert.equal(M.mapTransaction({ cKind: 'S' }, 'EMA').side, 'SELL');
  assert.equal(M.mapTransaction({ cKind: 'other' }, 'EMA').side, 'other');
});

test('cash operation signs', () => {
  assert.equal(
    M.mapFinancialOp({ mAmount: 12, cSettlementCharacter: 'OBCIAZENIE' }, 'EMA')
      .amount,
    -12
  );
  assert.equal(
    M.mapFinancialOp({ mAmount: -12, cSettlementCharacter: 'UZNANIE' }, 'EMA')
      .amount,
    12
  );
  assert.equal(M.mapFinancialOp({}, 'EMA').amount, null);
});

test('orders and rates', () => {
  assert.equal(
    M.mapOrder({ cOrderID: '123', iNumberAccomplished: 4 }, 'IKZE').qtyExecuted,
    4
  );
  assert.deepEqual(
    M.mapCurrencyRates({
      currencyRates: [
        { currency: 'USD', rate: 4, multiplier: 1, date: '2026-01-01' },
      ],
    }),
    [{ currency: 'USD', rate: 4, multiplier: 1, date: '2026-01-01' }]
  );
});

test('bundle sums and flat arrays', () => {
  const bundle = M.buildExportBundle({
    accounts: {
      EMA: {
        financialState: { totalCash: 100, availableCash: 100, balance: 0 },
        positions: [{ marketValuePln: 80, unrealizedPnlPln: 5 }],
        transactions: [{ side: 'BUY' }],
      },
      IKE: {
        financialState: { totalCash: 50, availableCash: 50, balance: 50 },
        positions: [{ marketValuePln: 150, unrealizedPnlPln: -2 }],
      },
    },
  });

  assert.equal(bundle.schema, 'emakler-portfolio-export/v1');
  assert.deepEqual(bundle.summary.grandTotal, {
    totalEquityPln: 380,
    brokerageEquityPln: 280,
    cashPln: 150,
    brokerageBalancePln: 50,
    positionsPln: 230,
    unrealizedPnlPln: 3,
  });
  assert.equal(bundle.positions.length, 2);
  assert.equal(bundle.transactions.length, 1);
});

test('CSV escaping and exports', () => {
  assert.equal(
    E.toCsv([{ a: 'a,"b"\n', b: null }], ['a', 'b']),
    'a,b\r\n"a,""b""\n",\r\n'
  );
  const empty = { positions: [], transactions: [], financialHistory: [], orders: [] };
  for (const key of Object.keys(empty)) {
    assert(E[key + 'ToCsv'](empty).includes('accountType'));
  }
});

test('manifest security invariants', () => {
  const manifestPath = path.join(__dirname, '../extension/manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ['storage']);
  assert(!manifest.host_permissions);
  assert.equal(manifest.content_scripts.length, 2);

  for (const script of manifest.content_scripts) {
    assert.deepEqual(script.matches, ['https://emakler.mbank.pl/*']);
  }

  assert.equal(manifest.content_scripts[0].world, 'MAIN');
  assert.equal(manifest.content_scripts[1].world, 'ISOLATED');

  const urls = JSON.stringify(manifest).match(/https?:[^"\s]+/g) || [];
  assert(urls.every((url) => url === 'https://emakler.mbank.pl/*'));
});

test('sweep restores account on success and failure', () => {
  execFileSync(process.execPath, [path.join(__dirname, 'integration.js')], {
    stdio: 'pipe',
  });
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
