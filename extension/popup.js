'use strict';

const KEY = 'emaklerExport:state:v1';
const M = window.EMAKLER_MAP;
const E = window.EMAKLER_EXPORT;

let state = {};
let awaiting = false;

const $ = (id) => document.getElementById(id);

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

function download(kind) {
  const bundle = M.buildExportBundle(state);
  const isJson = kind === 'json';
  const content = isJson
    ? JSON.stringify(bundle, null, 2)
    : E[kind + 'ToCsv'](bundle);
  const name = `emakler-${isJson ? 'portfolio' : kind}-${stamp()}.${isJson ? 'json' : 'csv'}`;
  const mime = isJson ? 'application/json' : 'text/csv;charset=utf-8';
  E.triggerDownload(content, name, mime);
}

function render() {
  const target = $('accounts');
  target.replaceChildren();

  for (const type of ['EMA', 'IKE', 'IKZE']) {
    const account = state.accounts?.[type];
    const row = document.createElement('div');
    row.className = 'row';

    const name = document.createElement('strong');
    name.textContent = type;

    const checks = document.createElement('span');
    checks.className = 'checks';

    for (const key of ['pos', 'bal', 'tx', 'cash', 'orders']) {
      const done = Boolean(account?.captured?.[key]);
      const part = document.createElement('span');
      part.className = done ? 'yes' : '';
      part.textContent = `${done ? '✓' : '○'} ${key}  `;
      checks.append(part);
    }

    row.append(name, checks);
    target.append(row);

    const remaining = account?.financialState?.ikeIkzeLimit?.remaining;
    if (type !== 'EMA' && remaining != null) {
      const limit = document.createElement('div');
      limit.className = 'limit';
      limit.textContent = `Remaining contribution limit: ${remaining.toLocaleString('pl-PL')} PLN`;
      target.append(limit);
    }
  }

  const status = $('status');
  status.className = 'status';

  if (state.status === 'sweeping') {
    const stage = state.progress?.stage || 'Capturing';
    const acct = state.progress?.accountType ? `: ${state.progress.accountType}` : '';
    const idx = state.progress?.index
      ? ` (${state.progress.index}/${state.progress.total})`
      : '';
    status.textContent = `${stage}${acct}${idx}…`;
  } else if (state.status === 'error') {
    status.textContent = state.error || 'Capture failed.';
    status.classList.add('error');
  } else if (state.status === 'ready') {
    status.textContent = `Captured ${Object.keys(state.accounts || {}).length} account(s).`;
    status.classList.add('ok');
  } else {
    status.textContent = 'Open eMakler and capture your portfolio.';
  }

  $('capture').disabled = state.status === 'sweeping';
}

async function send(cmd, extra = {}) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    throw new Error('Open an eMakler tab first.');
  }
  return chrome.tabs.sendMessage(tab.id, { cmd, ...extra });
}

$('capture').addEventListener('click', async () => {
  try {
    awaiting = true;
    const response = await send('SWEEP_ALL', {
      lookbackDays: Number($('lookback').value),
    });
    if (!response?.ok) {
      throw new Error(response?.error || 'Unable to start capture.');
    }
  } catch (err) {
    awaiting = false;
    $('status').textContent =
      'Open and refresh an eMakler tab, then try again. ' + (err.message || '');
    $('status').className = 'status error';
  }
});

for (const kind of ['json', 'positions', 'transactions', 'financialHistory', 'orders']) {
  $(kind).addEventListener('click', () => download(kind));
}

$('clear').addEventListener('click', async () => {
  if (state.status === 'sweeping') return;
  try {
    const response = await send('CLEAR_DATA');
    if (!response?.ok) throw new Error();
  } catch (_) {
    await chrome.storage.local.remove(KEY);
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes[KEY]) return;
  state = changes[KEY].newValue || {};
  render();

  if (awaiting && state.status === 'ready') {
    awaiting = false;
    download('json');
  }
  if (state.status === 'error') {
    awaiting = false;
  }
});

chrome.storage.local.get(KEY).then((stored) => {
  state = stored[KEY] || {};
  if (state.lookbackDays) {
    $('lookback').value = String(state.lookbackDays);
  }
  render();
});
