const element = id => document.getElementById(id);
const toggle = element('toggle');
const hint = element('hint');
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

preparePage().catch(unavailable);
