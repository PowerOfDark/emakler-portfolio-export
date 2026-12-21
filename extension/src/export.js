(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.EMAKLER_EXPORT = api;
  }
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  const COLUMNS = {
    positions: [
      'accountType',
      'symbol',
      'isin',
      'exchange',
      'exchangeDisplay',
      'assetType',
      'qty',
      'blockedQty',
      'price',
      'avgPrice',
      'avgPricePln',
      'currency',
      'fxRate',
      'marketValuePln',
      'marketValueNative',
      'unrealizedPnlPln',
      'unrealizedPnlPct',
      'quoteDate',
      'thematicName',
    ],
    transactions: [
      'accountType',
      'side',
      'orderId',
      'clearingNote',
      'timestamp',
      'sessionDate',
      'isin',
      'symbol',
      'exchange',
      'exchangeDisplay',
      'qty',
      'price',
      'priceCurrency',
      'value',
      'currency',
      'commission',
      'commissionCurrency',
    ],
    financialHistory: [
      'accountType',
      'operationId',
      'date',
      'amount',
      'currency',
      'settlementCharacter',
      'opType',
      'opSubType',
      'title',
    ],
    orders: [
      'accountType',
      'orderId',
      'disposalId',
      'timestamp',
      'isin',
      'symbol',
      'type',
      'status',
      'sessionDate',
      'validityDate',
      'qty',
      'qtyAfterReduction',
      'qtyExecuted',
      'priceLimit',
      'priceLimitOption',
      'orderType',
      'currency',
      'stockCurrency',
      'state',
      'exchangeDisplay',
      'exchange',
      'statusText',
      'typeText',
    ],
  };

  function escapeCsvCell(value) {
    const text = value == null ? '' : String(value);
    if (/[",\r\n]/.test(text)) {
      return '"' + text.replace(/"/g, '""') + '"';
    }
    return text;
  }

  function toCsv(rows, columns) {
    const header = columns.map(escapeCsvCell).join(',');
    const lines = rows.map((row) =>
      columns.map((col) => escapeCsvCell(row[col])).join(',')
    );
    return [header, ...lines].join('\r\n') + '\r\n';
  }

  function triggerDownload(content, filename, mimeType) {
    const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  return {
    toCsv,
    positionsToCsv: (bundle) => toCsv(bundle.positions, COLUMNS.positions),
    transactionsToCsv: (bundle) => toCsv(bundle.transactions, COLUMNS.transactions),
    financialHistoryToCsv: (bundle) =>
      toCsv(bundle.financialHistory, COLUMNS.financialHistory),
    ordersToCsv: (bundle) => toCsv(bundle.orders, COLUMNS.orders),
    triggerDownload,
  };
});
