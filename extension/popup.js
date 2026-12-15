import { defaultModel } from './router.js';

const element = id => document.getElementById(id);
const toggle = element('toggle');
const hint = element('hint');
const key = element('key');
const model = element('model');
const feedback = element('feedback');
let hasKey = false;
let enabled = false;

function render(on) {
  enabled = on;
  toggle.setAttribute('aria-checked', String(on));
  toggle.disabled = false;
  hint.replaceChildren();
  if (on) {
    const word = document.createElement('mark');
    word.textContent = 'word';
    hint.append('Double-click a ', word, ' or select text, then click the button below it. Reload to turn Margin off.');
  } else {
    hint.textContent = 'Off by default. Turn it on to see a small button when you select text.';
  }
}

function unavailable() {
  toggle.disabled = true;
  toggle.setAttribute('aria-checked', 'false');
  hint.textContent = 'Margin can’t run here. Try a regular web page with selectable text.';
}

async function preparePage() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url || !/^https?:/.test(tab.url)) return unavailable();
  const url = new URL(tab.url);
  element('domain').textContent = url.hostname;
  if (url.hostname === 'chromewebstore.google.com') return unavailable();
  const message = type => chrome.tabs.sendMessage(tab.id, { type }, { frameId: 0 });
  const status = await message('status').catch(() => null);
  render(status?.on === true);

  const summarize = element('summarize');
  summarize.disabled = false;
  summarize.addEventListener('click', async () => {
    summarize.disabled = true;
    try {
      if (!(await chrome.storage.local.get('key')).key) {
        document.querySelector('#home details').open = true;
        feedback.textContent = 'Add your key to summarize a page.';
        key.focus();
        return;
      }
      // Bind the request to this document so a navigation cannot substitute another page.
      const [source] = await chrome.scripting.executeScript({
        target: { tabId: tab.id }, func: () => location.href
      });
      if (source.result !== tab.url) throw new Error();
      const params = new URLSearchParams({ tab: tab.id, doc: source.documentId });
      await chrome.windows.create({
        url: chrome.runtime.getURL('summary.html?' + params), type: 'popup',
        width: Math.min(720, screen.availWidth), height: Math.min(780, screen.availHeight)
      });
    } catch {
      element('notice').textContent = 'Could not open a summary. Reopen Margin on a regular web page.';
    } finally {
      summarize.disabled = false;
    }
  });

  toggle.addEventListener('click', async () => {
    toggle.disabled = true;
    try {
      if (enabled) {
        await message('off');
      } else {
        const [result] = await chrome.scripting.executeScript({
          target: { tabId: tab.id }, files: ['reader.js']
        });
        if (result.result !== true) return unavailable();
      }
      render(!enabled);
    } catch {
      unavailable();
    }
  });
}

function showSettings(saved, id) {
  hasKey = saved;
  key.value = '';
  key.placeholder = saved ? 'Key saved. Paste to replace it' : 'Paste your key';
  model.value = id || defaultModel;
  element('remove').hidden = !saved;
  element('settings').textContent = saved ? 'OpenRouter settings' : 'Set up OpenRouter';
}

async function prepareSettings() {
  await chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
  const saved = await chrome.storage.local.get(['key', 'model']);
  showSettings(Boolean(saved.key), saved.model);
  document.querySelector('form').addEventListener('submit', async event => {
    event.preventDefault();
    const value = key.value.trim();
    const id = model.value.trim() || defaultModel;
    if ((!value && !hasKey) || (value && !/^sk-or-[!-~]+$/.test(value))) {
      feedback.textContent = 'Enter an OpenRouter key that starts with sk-or-.';
      return key.focus();
    }
    if (!/^[\w.-]+\/[\w.:/-]+$/.test(id) || id.startsWith('sk-or-')) {
      feedback.textContent = 'Use a model ID like ' + defaultModel;
      return model.focus();
    }
    try {
      await chrome.storage.local.set(value ? { key: value, model: id } : { model: id });
      showSettings(true, id);
      feedback.textContent = 'Saved. Close settings to return to this page.';
    } catch {
      feedback.textContent = 'Could not save your settings. Please try again.';
    }
  });
  element('remove').addEventListener('click', async () => {
    await chrome.storage.local.remove('key');
    showSettings(false, model.value);
    feedback.textContent = 'Key removed. The built-in glossary still works.';
  });
}

preparePage().catch(unavailable);
prepareSettings().catch(() => { feedback.textContent = 'Could not open local storage.'; });
