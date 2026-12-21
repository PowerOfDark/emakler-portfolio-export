'use strict';

const KEY = 'emaklerExport:state:v1';

async function updateBadge(state) {
  const count = Object.keys(state?.accounts || {}).length;
  const sweeping = state?.status === 'sweeping';

  await chrome.action.setBadgeBackgroundColor({
    color: sweeping ? '#3b82f6' : '#16a36a',
  });
  await chrome.action.setBadgeText({
    text: sweeping ? '...' : count ? String(count) : '',
  });
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[KEY]) {
    updateBadge(changes[KEY].newValue);
  }
});

chrome.runtime.onStartup.addListener(() => {
  chrome.storage.local.get(KEY).then((stored) => updateBadge(stored[KEY]));
});
