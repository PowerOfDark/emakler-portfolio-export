(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; if (root) root.EMAKLER_EXPORT = api; })(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  const columns = {
    positions: ['accountType','symbol','isin','exchange','exchangeDisplay','assetType','qty','blockedQty','price','avgPrice','avgPricePln','currency','fxRate','marketValuePln','marketValueNative','unrealizedPnlPln','unrealizedPnlPct','quoteDate','thematicName'],
    transactions: ['accountType','side','orderId','clearingNote','timestamp','sessionDate','isin','symbol','exchange','exchangeDisplay','qty','price','priceCurrency','value','currency','commission','commissionCurrency'],
    financialHistory: ['accountType','operationId','date','amount','currency','settlementCharacter','opType','opSubType','title'],
    orders: ['accountType','orderId','disposalId','timestamp','isin','symbol','type','status','sessionDate','validityDate','qty','qtyAfterReduction','qtyExecuted','priceLimit','priceLimitOption','orderType','currency','stockCurrency','state','exchangeDisplay','exchange','statusText','typeText']
  };
  function toCsv(rows, cols) { const esc = v => { const s = v == null ? '' : String(v); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }; return [cols.map(esc).join(','), ...rows.map(r => cols.map(c => esc(r[c])).join(','))].join('\r\n') + '\r\n'; }
  function triggerDownload(content, filename, mimeType) { const url = URL.createObjectURL(new Blob([content], { type: mimeType })); const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(url), 30000); }
  return { toCsv, positionsToCsv: b => toCsv(b.positions, columns.positions), transactionsToCsv: b => toCsv(b.transactions, columns.transactions), financialHistoryToCsv: b => toCsv(b.financialHistory, columns.financialHistory), ordersToCsv: b => toCsv(b.orders, columns.orders), triggerDownload };
});
