'use strict';
const KEY = 'emaklerExport:state:v1';
async function badge(state) { const count = Object.keys(state?.accounts || {}).length; await chrome.action.setBadgeBackgroundColor({ color: state?.status === 'sweeping' ? '#3b82f6' : '#16a36a' }); await chrome.action.setBadgeText({ text: state?.status === 'sweeping' ? '...' : count ? String(count) : '' }); }
chrome.storage.onChanged.addListener((changes, area) => { if (area === 'local' && changes[KEY]) badge(changes[KEY].newValue); });
chrome.runtime.onStartup.addListener(() => chrome.storage.local.get(KEY).then(x => badge(x[KEY])));
