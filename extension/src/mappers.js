(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.EMAKLER_MAP = api;
  }
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  const ACCOUNT_TYPES = ['EMA', 'IKE', 'IKZE'];

  function stripXssi(text) {
    return String(text).replace(/^\)\]\}',?\s*/, '');
  }

  function parseJsonXssi(text) {
    return JSON.parse(stripXssi(text));
  }

  function num(value) {
    if (value === null || value === undefined || value === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  function str(value) {
    return typeof value === 'string' || typeof value === 'number'
      ? String(value)
      : null;
  }

  function mapAccountMeta(raw = {}) {
    return {
      accountType: str(raw.accountType),
      accountName: str(raw.accountName),
      accountNumber: str(raw.accountNumber),
      accountCode: str(raw.accountCode),
      diAccountNumber: str(raw.diAccountNumber),
      isActive: raw.isActive === true,
      promakStatus: str(raw.promakStatus),
      isIkeIkzeTransferCompleted: raw.isIkeIkzeTransferCompleted === true,
    };
  }

  function mapFinancialState(raw = {}) {
    return {
      availableCash: num(raw.srodkiDostepne),
      totalCash: num(raw.finanseRazem),
      brokerageAccountNumber: str(raw.numerRachunkuDM),
      balance: num(raw.biezaceSaldo),
      transactionBalance: num(raw.biezaceSaldoTrans),
      basic: num(raw.podstawowe),
      blocked: num(raw.blokowane),
      freeReceivables: num(raw.naleznosciWolne),
      totalReceivables: num(raw.naleznosciOgolem),
      marginDeposit: num(raw.depozytZabezpieczajacy),
      cashDeposit: num(raw.depozytWGotowce),
      depositToSupplement: num(raw.depozytDoUzupelnienia),
      currency: str(raw.currencyDM),
      accountType: str(raw.accountType),
      ikeIkzeLimit: raw.ikeIkzeLimit
        ? {
            remaining: num(raw.ikeIkzeLimit.pozostaloDoWplaty),
            year: num(raw.ikeIkzeLimit.limitRok),
          }
        : null,
    };
  }

  function mapPosition(raw = {}, accountType) {
    return {
      accountType,
      symbol: str(raw.walor),
      isin: str(raw.isin),
      exchange: str(raw.stockMarket),
      exchangeDisplay: str(raw.displayStockMarket),
      assetType: str(raw.type || raw.typ),
      qty: num(raw.liczba),
      blockedQty: num(raw.blokady),
      price: num(raw.price),
      avgPrice: num(raw.avgPrice),
      avgPricePln: num(raw.avgPricePln),
      currency: str(raw.waluta),
      fxRate: num(raw.currencyRate),
      marketValuePln: num(raw.value),
      marketValueNative: num(raw.originalCurrencyValuation),
      unrealizedPnlPln: num(raw.zs),
      unrealizedPnlPct: num(raw.zsp),
      quoteDate: str(raw.dateOfQuotation),
      thematicName: str(raw.thematicName),
    };
  }

  function mapTransaction(raw = {}, accountType) {
    const kind = str(raw.cKind);
    return {
      accountType,
      side: kind === 'K' ? 'BUY' : kind === 'S' ? 'SELL' : kind,
      orderId: str(raw.cOrderId),
      clearingNote: str(raw.cClearingNote),
      timestamp: str(raw.cTimeStamp),
      sessionDate: str(raw.dSessionDate),
      isin: str(raw.cISINCode),
      symbol: str(raw.cName),
      exchange: str(raw.stockMarket),
      exchangeDisplay: str(raw.stockMarketName),
      qty: num(raw.iQuantity),
      price: num(raw.dPrice1),
      priceCurrency: str(raw.dPrice1Currency),
      value: num(raw.mValue),
      currency: str(raw.cCurrency),
      commission: num(raw.mCommission),
      commissionCurrency: str(raw.cCommissionCurrency),
    };
  }

  function mapFinancialOp(raw = {}, accountType) {
    let amount = num(raw.mAmount);
    const character = str(raw.cSettlementCharacter);
    if (amount !== null && character === 'OBCIAZENIE') {
      amount = -Math.abs(amount);
    }
    if (amount !== null && character === 'UZNANIE') {
      amount = Math.abs(amount);
    }

    return {
      accountType,
      operationId: str(raw.cOperationId),
      date: str(raw.dOperationDate),
      amount,
      currency: str(raw.cCurrency),
      settlementCharacter: character,
      opType: str(raw.cOperationType),
      opSubType: str(raw.cOperationSubType),
      title: str(raw.cTitle),
    };
  }

  function mapOrder(raw = {}, accountType) {
    return {
      accountType,
      orderId: str(raw.cOrderID),
      disposalId: str(raw.cDisposalID),
      timestamp: str(raw.cTimestamp),
      isin: str(raw.cISINCode),
      symbol: str(raw.cName),
      type: str(raw.cType),
      status: str(raw.cStatus),
      sessionDate: str(raw.dSessionDate),
      validityDate: str(raw.dValidityDate),
      qty: num(raw.iNumber),
      qtyAfterReduction: num(raw.iNumberAfterRed),
      qtyExecuted: num(raw.iNumberAccomplished),
      priceLimit: num(raw.mPriceLimit),
      priceLimitOption: str(raw.cPriceLimitOption),
      orderType: str(raw.cPWtype),
      currency: str(raw.cCurrency),
      stockCurrency: str(raw.cStockCurrency),
      state: str(raw.cStan),
      exchangeDisplay: str(raw.stockMarketName),
      exchange: str(raw.stockMarket),
      statusText: str(raw.statusText),
      typeText: str(raw.typeText),
    };
  }

  function mapCurrencyRates(raw = {}) {
    const rates = Array.isArray(raw.currencyRates) ? raw.currencyRates : [];
    return rates.map((entry) => ({
      currency: str(entry.currency),
      rate: num(entry.rate),
      multiplier: num(entry.multiplier),
      date: str(entry.date),
    }));
  }

  function buildExportBundle(state = {}) {
    const accounts = {};
    const flat = {
      positions: [],
      transactions: [],
      financialHistory: [],
      orders: [],
    };
    const summary = {
      accounts: {},
      grandTotal: {
        totalEquityPln: 0,
        brokerageEquityPln: 0,
        cashPln: 0,
        brokerageBalancePln: 0,
        positionsPln: 0,
        unrealizedPnlPln: 0,
      },
    };

    for (const type of ACCOUNT_TYPES) {
      const source = (state.accounts || {})[type];
      if (!source) continue;

      const account = {
        meta: source.meta || null,
        financialState: source.financialState || null,
        positions: source.positions || [],
        transactions: source.transactions || [],
        financialHistory: source.financialHistory || [],
        orders: source.orders || [],
        currentTransactions: source.currentTransactions || [],
        currentOrders: source.currentOrders || [],
        captured: source.captured || {},
      };
      accounts[type] = account;

      for (const key of Object.keys(flat)) {
        flat[key].push(...account[key]);
      }

      const cashPln =
        account.financialState?.totalCash ??
        account.financialState?.availableCash ??
        0;
      const brokerageBalancePln = account.financialState?.balance ?? 0;
      const positionsPln = account.positions.reduce(
        (sum, pos) => sum + (pos.marketValuePln || 0),
        0
      );
      const unrealizedPnlPln = account.positions.reduce(
        (sum, pos) => sum + (pos.unrealizedPnlPln || 0),
        0
      );

      const accountSummary = {
        totalEquityPln: cashPln + positionsPln,
        brokerageEquityPln: brokerageBalancePln + positionsPln,
        cashPln,
        brokerageBalancePln,
        positionsPln,
        unrealizedPnlPln,
      };
      summary.accounts[type] = accountSummary;

      for (const key of Object.keys(accountSummary)) {
        summary.grandTotal[key] += accountSummary[key];
      }
    }

    return {
      schema: 'emakler-portfolio-export/v1',
      exportedAt: new Date().toISOString(),
      lookbackDays: state.lookbackDays || 365,
      currencyRates: state.currencyRates || [],
      summary,
      accounts,
      ...flat,
    };
  }

  return {
    stripXssi,
    parseJsonXssi,
    mapAccountMeta,
    mapFinancialState,
    mapPosition,
    mapTransaction,
    mapFinancialOp,
    mapOrder,
    mapCurrencyRates,
    buildExportBundle,
  };
});
