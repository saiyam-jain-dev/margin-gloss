import { explain } from './router.js';
import { glossary } from './glossary.js';
import { examples } from './examples.js';

chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.remove(['key', 'model']);
});

chrome.runtime.onConnect.addListener(port => {
  if (port.name !== 'margin-selection' || port.sender?.frameId !== 0 ||
      !port.sender.tab || !/^https?:/.test(port.sender.url)) return;

  const controller = new AbortController();
  port.onDisconnect.addListener(() => controller.abort());
  async function respond(request) {
    port.onMessage.removeListener(respond);
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(26000)]);
    try {
      const word = request.action === 'Define' && request.text.toLowerCase();
      let result;
      if (word && Object.hasOwn(glossary, word)) {
        result = { answer: glossary[word], local: true };
      } else {
        result = await explain(request, signal);
      }
      if (word && result.answer && !controller.signal.aborted && !port.sender.tab.incognito) {
        const [meaning, ...uses] = result.answer.split(/\s+(?:[-*]\s*)?example(?:\s*\d+)?\s*:\s*/i);
        const entry = {
          word: request.text, meaning: meaning.trim(),
          examples: result.local ? examples[word] : uses.map(line => line.trim()).filter(Boolean),
          time: Date.now()
        };
        // Store each word separately so concurrent lookups cannot overwrite other words.
        try {
          await chrome.storage.local.set({ ['word:' + word]: entry });
        } catch {
          result.answer += '\n\nCould not save this word. Check your Chrome storage.';
        }
      }
      if (!controller.signal.aborted) port.postMessage(result);
    } catch {
      if (!controller.signal.aborted) port.disconnect();
    }
  }
  port.onMessage.addListener(respond);
});
