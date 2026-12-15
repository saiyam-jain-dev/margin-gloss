import { explain } from './router.js';
import { glossary } from './glossary.js';

chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });

chrome.runtime.onConnect.addListener(port => {
  if (port.name !== 'margin-selection' || port.sender?.frameId !== 0 ||
      !port.sender.tab || !/^https?:/.test(port.sender.url)) return;

  const controller = new AbortController();
  port.onDisconnect.addListener(() => controller.abort());
  async function respond(request) {
    port.onMessage.removeListener(respond);
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(26000)]);
    try {
      const settings = await chrome.storage.local.get(['key', 'model']);
      const word = request.action === 'Define' && request.text.toLowerCase();
      let result;
      if (word && Object.hasOwn(glossary, word)) {
        result = { answer: glossary[word], local: true };
      } else {
        result = await explain(request, settings, signal);
      }
      if (!controller.signal.aborted) port.postMessage(result);
    } catch {
      if (!controller.signal.aborted) port.disconnect();
    }
  }
  port.onMessage.addListener(respond);
});
