(() => {
  // This script runs in Chrome's isolated world only after the page switch is turned on.
  if (globalThis.marginActive) return true;
  if (document.contentType === 'application/pdf' || !document.body) return false;
  globalThis.marginActive = true;
  const page = location.href;
  const events = new AbortController();
  const options = { capture: true, signal: events.signal };
  let host, root, port, timer, anchor;
  let selecting = false;

  function dismiss() {
    clearTimeout(timer);
    port?.disconnect();
    port = null;
    host?.remove();
    host = root = anchor = null;
  }

  function disable() {
    dismiss();
    events.abort();
    chrome.runtime.onMessage.removeListener(receive);
    globalThis.marginActive = false;
  }

  function receive(message, sender, respond) {
    if (message.type === 'off') disable();
    if (message.type === 'status' || message.type === 'off') respond({ on: globalThis.marginActive });
  }

  function create(tag, text, parent = root) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    parent.append(node);
    return node;
  }

  function button(label, action, parent) {
    const node = create('button', label, parent);
    node.type = 'button';
    node.addEventListener('click', event => {
      if (event.isTrusted) action();
    });
    return node;
  }

  const style = new CSSStyleSheet();
  style.replaceSync(`
    * { box-sizing: border-box; font: 14px/21px "Segoe UI", system-ui, sans-serif; text-align: left; color: #202922 }
    button { border: 0; background: transparent; padding: 0; cursor: pointer; font-weight: 600; color: #175a44; border-radius: 4px }
    button:focus-visible { outline: 2px solid #c78821; outline-offset: 2px }
    button:hover { text-decoration: underline; text-underline-offset: 3px }
    .ask { background: #155740; border: 1px solid #ffffff38; color: #fffefa; border-radius: 8px;
      padding: 0 12px; height: 32px; display: flex; gap: 8px; align-items: center; font-size: 13px;
      box-shadow: 0 2px 8px #10191029, 0 1px 2px #1019101c }
    .ask::before { content: ""; width: 9px; height: 13px; background: #ffd267; clip-path: polygon(0 0,100% 0,100% 100%,50% 74%,0 100%) }
    .ask:hover { background: #0c4531; text-decoration: none }
    section { width: min(352px, 100vw - 24px); max-height: calc(100vh - 24px); overflow: auto;
      background: #fffefa; border: 1px solid #1c302125; border-radius: 12px; padding: 16px;
      box-shadow: 0 6px 24px #1222151f, 0 1px 4px #12221516; overscroll-behavior: contain }
    header, footer { display: flex; align-items: center; justify-content: space-between; gap: 12px }
    span { font: 21px/26px Georgia, serif; background: linear-gradient(transparent 68%, #ffe39b 68%, #ffe39b 92%, transparent 92%);
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
    header button { flex: none; width: 28px; height: 28px; font: 21px/24px system-ui; text-align: center; color: #555e56 }
    header button:hover { background: #8882; text-decoration: none }
    p { margin: 8px 0 0; white-space: pre-line; overflow-wrap: anywhere; font-size: 15px; line-height: 23px; user-select: text }
    footer { border-top: 1px solid #81857e38; padding-top: 12px; margin-top: 16px }
    footer, footer button { font-size: 12px; line-height: 16px; color: #596059 }
    footer button { color: #175a44 }
    @media (prefers-color-scheme: dark) {
      section { background: #202521; border-color: #ffffff36 }
      p, span { color: #f5f6ee }
      span { background: linear-gradient(transparent 68%, #705829 68%, #705829 92%, transparent 92%) }
      footer, header button { color: #c0c8bf }
      footer button { color: #9ee2c1 }
    }
  `);

  function position() {
    const { width, height } = host.getBoundingClientRect();
    const { x, top, bottom } = anchor;
    const below = bottom + 8;
    const y = below + height <= innerHeight - 8 ? below : top - height - 8;
    const fit = (n, max) => Math.max(8, Math.min(n, max - 8)) + 'px';
    host.style.setProperty('top', fit(y, innerHeight - height), 'important');
    host.style.setProperty('left', fit(x - width / 2, innerWidth - width), 'important');
  }

  function showAnswer(text, action) {
    root.replaceChildren();
    const card = create('section');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', 'Margin');
    const header = create('header', '', card);
    const title = { Define: text, Explain: 'In plain English', Summarize: 'Summary' }[action];
    create('span', title, header);
    const close = button('×', dismiss, header);
    close.setAttribute('aria-label', 'Close');
    const answer = create('p', 'Reading your selection...', card);
    answer.setAttribute('role', 'status');
    const footer = create('footer', 'Margin', card);
    button('Turn off for this page', disable, footer);
    position();
    function finish(result) {
      answer.textContent = result.error || result.answer;
      footer.firstChild.textContent = result.local ? 'Built-in glossary' : result.error ? 'Margin' : 'OpenRouter';
      position();
    }
    if (text.length > 120000) return finish({ error: 'Select up to 120,000 characters at a time.' });
    try {
      const request = chrome.runtime.connect({ name: 'margin-selection' });
      port = request;
      request.onMessage.addListener(result => {
        if (port !== request) return;
        port = null;
        request.disconnect();
        finish(result);
      });
      request.onDisconnect.addListener(() => {
        if (port !== request) return;
        port = null;
        finish({ error: 'Margin lost its connection. Reload this page and turn Margin on again.' });
      });
      request.postMessage({ text, action });
    } catch {
      finish({ error: 'Reload this page and turn Margin on again.' });
    }
  }

  function editable(node) {
    const el = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
    return el?.isContentEditable || el?.closest('input,textarea,select,[role="textbox"],.monaco-editor,.cm-editor,.CodeMirror,.ace_editor');
  }

  function offer(pointer) {
    if (page !== location.href || !chrome.runtime.id) return disable();
    const selection = getSelection();
    if (!selection?.rangeCount || selection.isCollapsed || editable(document.activeElement) ||
        editable(selection.anchorNode) || editable(selection.focusNode)) return;
    const text = selection.toString().trim();
    if (!text) return;
    const range = selection.getRangeAt(0);
    const end = range.cloneRange();
    end.collapse(selection.focusNode === range.startContainer && selection.focusOffset === range.startOffset);
    const bounds = range.getBoundingClientRect();
    const caret = end.getBoundingClientRect();
    const single = caret.height && bounds.height <= caret.height * 1.4;
    const visible = caret.height && caret.top < innerHeight && caret.bottom > 0;
    const rect = single || !visible ? bounds : caret;
    anchor = {
      x: single ? rect.left + rect.width / 2 : pointer?.x ?? rect.left,
      top: rect.height > innerHeight ? pointer?.y ?? innerHeight / 2 : rect.top,
      bottom: rect.height > innerHeight ? pointer?.y ?? innerHeight / 2 : rect.bottom
    };
    const word = text.length <= 80 && /^[\p{L}\p{N}_$][\p{L}\p{N}._$'’+#-]*$/u.test(text);
    const action = word ? 'Define' : text.length > 550 || text.split(/\s+/).length > 85 ? 'Summarize' : 'Explain';
    host = document.createElement('div');
    host.lang = 'en';
    host.popover = 'manual';
    host.style.cssText = 'all:initial!important;position:fixed!important;inset:auto!important;display:block!important;width:max-content!important;direction:ltr!important';
    root = host.attachShadow({ mode: 'closed' });
    root.adoptedStyleSheets = [style];
    const ask = button(action, () => {
      if (location.href !== page || getSelection()?.toString().trim() !== text) return dismiss();
      showAnswer(text, action);
    });
    ask.className = 'ask';
    ask.addEventListener('mousedown', event => event.preventDefault());
    document.body.append(host);
    host.showPopover();
    position();
  }

  function schedule(pointer) {
    dismiss();
    timer = setTimeout(() => offer(pointer), 135);
  }

  chrome.runtime.onMessage.addListener(receive);
  window.addEventListener('pointerdown', event => {
    if (host && event.composedPath().includes(host)) return;
    dismiss();
    selecting = event.isTrusted && event.button === 0 && !editable(event.composedPath()[0]);
  }, options);
  window.addEventListener('pointerup', event => {
    if (selecting && event.isTrusted && event.button === 0) schedule({ x: event.clientX, y: event.clientY });
    selecting = false;
  }, options);
  window.addEventListener('pointercancel', () => { selecting = false; }, options);
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape') dismiss();
  }, options);
  window.addEventListener('keyup', event => {
    if (!event.isTrusted || (host && event.composedPath().includes(host))) return;
    if ((event.shiftKey && /^(Arrow\w+|Home|End|PageUp|PageDown)$/.test(event.key)) ||
        ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a')) schedule();
  }, options);
  window.addEventListener('copy', event => {
    if (!host || !event.composedPath().includes(host)) dismiss();
  }, options);
  window.addEventListener('resize', dismiss, options);
  window.addEventListener('scroll', event => {
    if (!selecting && !event.composedPath().includes(host)) dismiss();
  }, options);
  window.addEventListener('pagehide', disable, options);
  window.navigation?.addEventListener('currententrychange', () => {
    if (location.href !== page) disable();
  }, options);
  return true;
})();
