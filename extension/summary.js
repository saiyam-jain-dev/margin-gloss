import { explain } from './router.js';

// Runs in the source tab. Read rendered text nodes, never field values or markup.
function readPage() {
  if (!document.body || document.contentType === 'application/pdf') return null;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const chunks = [];
  let length = 0;
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const parent = node.parentElement;
    if (!parent || parent.isContentEditable ||
        parent.closest('script,style,noscript,input,textarea,select,[hidden],[aria-hidden="true"],[role="textbox"],.monaco-editor,.cm-editor,.CodeMirror,.ace_editor')) continue;
    const value = node.data.trim();
    if (!value || !parent.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    range.selectNodeContents(node);
    if (!range.getClientRects().length) continue;
    chunks.push(value);
    length += value.length + 1;
    if (length > 120001) return { tooLong: true };
  }
  return { text: chunks.join('\n'), title: document.title, site: location.hostname };
}

const article = document.querySelector('article');
const heading = document.querySelector('h1');
const footer = document.querySelector('footer');
const controller = new AbortController();
window.addEventListener('pagehide', () => controller.abort());
document.getElementById('close').onclick = () => window.close();
window.addEventListener('keydown', event => {
  if (event.key === 'Escape') window.close();
});

function paragraph(text) {
  const p = document.createElement('p');
  p.textContent = text;
  article.append(p);
}

function failure(message) {
  heading.textContent = 'No summary available';
  article.replaceChildren();
  paragraph(message);
}

async function summarize() {
  const params = new URLSearchParams(location.search);
  const target = { tabId: Number(params.get('tab')), documentIds: [params.get('doc')] };
  const [frame] = await chrome.scripting.executeScript({ target, func: readPage });
  const page = frame?.result;
  if (page?.tooLong) return failure('This page exceeds 120,000 characters. Select a section on the page and summarize it instead.');
  if (!page?.text) return failure('Margin couldn’t find readable text. Try a page with selectable text.');
  document.getElementById('source').textContent = 'Page summary · ' + page.site;
  heading.textContent = page.title || page.site;
  paragraph('Summarizing the page in plain English...');
  const settings = await chrome.storage.local.get(['key', 'model']);
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(45000)]);
  const result = await explain({ action: 'Page', text: page.text }, settings, signal);
  if (result.error) return failure(result.error);
  article.replaceChildren();
  article.className = 'ready';
  result.answer.split(/\n+/).filter(line => line.trim()).forEach(paragraph);
  footer.textContent = 'Summarized with OpenRouter. Check important details on the original page.';
  footer.hidden = false;
}

summarize().catch(() => failure('Open Margin on the original page and try again.'));
