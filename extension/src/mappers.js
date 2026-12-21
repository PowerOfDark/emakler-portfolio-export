(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.EMAKLER_MAP = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  const stripXssi = text => String(text).replace(/^\)\]\}',?\s*/, '');
  const parseJsonXssi = text => JSON.parse(stripXssi(text));
  const num = v => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
  const str = v => typeof v === 'string' || typeof v === 'number' ? String(v) : null;
  function mapAccountMeta(r = {}) { return { accountType: str(r.accountType), accountName: str(r.accountName), accountNumber: str(r.accountNumber), accountCode: str(r.accountCode), diAccountNumber: str(r.diAccountNumber), isActive: r.isActive === true, promakStatus: str(r.promakStatus), isIkeIkzeTransferCompleted: r.isIkeIkzeTransferCompleted === true }; }
  function mapFinancialState(r = {}) { return { availableCash: num(r.srodkiDostepne), totalCash: num(r.finanseRazem), brokerageAccountNumber: str(r.numerRachunkuDM), balance: num(r.biezaceSaldo), transactionBalance: num(r.biezaceSaldoTrans), basic: num(r.podstawowe), blocked: num(r.blokowane), freeReceivables: num(r.naleznosciWolne), totalReceivables: num(r.naleznosciOgolem), marginDeposit: num(r.depozytZabezpieczajacy), cashDeposit: num(r.depozytWGotowce), depositToSupplement: num(r.depozytDoUzupelnienia), currency: str(r.currencyDM), accountType: str(r.accountType), ikeIkzeLimit: r.ikeIkzeLimit ? { remaining: num(r.ikeIkzeLimit.pozostaloDoWplaty), year: num(r.ikeIkzeLimit.limitRok) } : null }; }
  function mapPosition(r = {}, accountType) { return { accountType, symbol: str(r.walor), isin: str(r.isin), exchange: str(r.stockMarket), exchangeDisplay: str(r.displayStockMarket), assetType: str(r.type || r.typ), qty: num(r.liczba), blockedQty: num(r.blokady), price: num(r.price), avgPrice: num(r.avgPrice), avgPricePln: num(r.avgPricePln), currency: str(r.waluta), fxRate: num(r.currencyRate), marketValuePln: num(r.value), marketValueNative: num(r.originalCurrencyValuation), unrealizedPnlPln: num(r.zs), unrealizedPnlPct: num(r.zsp), quoteDate: str(r.dateOfQuotation), thematicName: str(r.thematicName) }; }
  function mapTransaction(r = {}, accountType) { const kind = str(r.cKind); return { accountType, side: kind === 'K' ? 'BUY' : kind === 'S' ? 'SELL' : kind, orderId: str(r.cOrderId), clearingNote: str(r.cClearingNote), timestamp: str(r.cTimeStamp), sessionDate: str(r.dSessionDate), isin: str(r.cISINCode), symbol: str(r.cName), exchange: str(r.stockMarket), exchangeDisplay: str(r.stockMarketName), qty: num(r.iQuantity), price: num(r.dPrice1), priceCurrency: str(r.dPrice1Currency), value: num(r.mValue), currency: str(r.cCurrency), commission: num(r.mCommission), commissionCurrency: str(r.cCommissionCurrency) }; }
  function mapFinancialOp(r = {}, accountType) { let amount = num(r.mAmount); const character = str(r.cSettlementCharacter); if (amount !== null && character === 'OBCIAZENIE') amount = -Math.abs(amount); if (amount !== null && character === 'UZNANIE') amount = Math.abs(amount); return { accountType, operationId: str(r.cOperationId), date: str(r.dOperationDate), amount, currency: str(r.cCurrency), settlementCharacter: character, opType: str(r.cOperationType), opSubType: str(r.cOperationSubType), title: str(r.cTitle) }; }
  function mapOrder(r = {}, accountType) { return { accountType, orderId: str(r.cOrderID), disposalId: str(r.cDisposalID), timestamp: str(r.cTimestamp), isin: str(r.cISINCode), symbol: str(r.cName), type: str(r.cType), status: str(r.cStatus), sessionDate: str(r.dSessionDate), validityDate: str(r.dValidityDate), qty: num(r.iNumber), qtyAfterReduction: num(r.iNumberAfterRed), qtyExecuted: num(r.iNumberAccomplished), priceLimit: num(r.mPriceLimit), priceLimitOption: str(r.cPriceLimitOption), orderType: str(r.cPWtype), currency: str(r.cCurrency), stockCurrency: str(r.cStockCurrency), state: str(r.cStan), exchangeDisplay: str(r.stockMarketName), exchange: str(r.stockMarket), statusText: str(r.statusText), typeText: str(r.typeText) }; }
  function mapCurrencyRates(r = {}) { return (Array.isArray(r.currencyRates) ? r.currencyRates : []).map(x => ({ currency: str(x.currency), rate: num(x.rate), multiplier: num(x.multiplier), date: str(x.date) })); }
  function buildExportBundle(state = {}) {
    const accounts = {}; const flat = { positions: [], transactions: [], financialHistory: [], orders: [] }; const summary = { accounts: {}, grandTotal: { totalEquityPln: 0, brokerageEquityPln: 0, cashPln: 0, brokerageBalancePln: 0, positionsPln: 0, unrealizedPnlPln: 0 } };
    for (const type of ['EMA', 'IKE', 'IKZE']) { const a = (state.accounts || {})[type]; if (!a) continue;
      const account = { meta: a.meta || null, financialState: a.financialState || null, positions: a.positions || [], transactions: a.transactions || [], financialHistory: a.financialHistory || [], orders: a.orders || [], currentTransactions: a.currentTransactions || [], currentOrders: a.currentOrders || [], captured: a.captured || {} }; accounts[type] = account;
      for (const key of Object.keys(flat)) flat[key].push(...account[key]);
      const cashPln = account.financialState?.totalCash ?? account.financialState?.availableCash ?? 0;
      const brokerageBalancePln = account.financialState?.balance ?? 0;
      const positionsPln = account.positions.reduce((n, p) => n + (p.marketValuePln || 0), 0);
      const unrealizedPnlPln = account.positions.reduce((n, p) => n + (p.unrealizedPnlPln || 0), 0);
      const s = { totalEquityPln: cashPln + positionsPln, brokerageEquityPln: brokerageBalancePln + positionsPln, cashPln, brokerageBalancePln, positionsPln, unrealizedPnlPln }; summary.accounts[type] = s; for (const k of Object.keys(s)) summary.grandTotal[k] += s[k];
    }
    return { schema: 'emakler-portfolio-export/v1', exportedAt: new Date().toISOString(), lookbackDays: state.lookbackDays || 365, currencyRates: state.currencyRates || [], summary, accounts, ...flat };
  }
  return { stripXssi, parseJsonXssi, mapAccountMeta, mapFinancialState, mapPosition, mapTransaction, mapFinancialOp, mapOrder, mapCurrencyRates, buildExportBundle };
});
