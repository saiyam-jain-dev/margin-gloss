# Margin

Margin explains selected text in plain English. It starts off on every page. Turn it on when you want help reading a document and leave it off when you're editing or copying code.

![A definition of idempotent below the selected word](docs/definition.png)

## Install in Chrome

1. Keep the `extension` folder somewhere permanent. If you downloaded a ZIP, extract it first.
2. Open `chrome://extensions`, turn on **Developer mode** and choose **Load unpacked**.
3. Select the folder that contains `manifest.json`. Pin Margin in Chrome's extensions menu for quick access.
4. In Margin, open **Set up OpenRouter**. Paste an [OpenRouter key](https://openrouter.ai/settings/keys) and choose **Save settings**. Skip this step if you only want the 46 built-in definitions.

Margin uses [NVIDIA Nemotron 3.5 Lightning on OpenRouter's free route](https://openrouter.ai/nvidia/nemotron-3.5-lightning:free). You can replace the model ID under **OpenRouter settings**. Other models may cost money. Margin never switches models on its own.

## Read a page

Click Margin in the toolbar and turn on **Use on this page**. Double-click a word like *idempotent*, drag across a paragraph, or select a code sample. One button appears near the selection.

| Button | What you get |
| --- | --- |
| Define | A word or identifier in plain English, usually with an example |
| Explain | The meaning of a phrase, a short passage or some code |
| Summarize | The main idea and important details of a long selection |

To summarize the whole page, click outside any editor and press Ctrl+A or Cmd+A. Check the selection before you click **Summarize**. It may include menus and other page text. The limit is 120,000 characters per request.

Press Escape, click elsewhere or copy your selection to dismiss the button. Turn Margin off with the toolbar switch or **Turn off for this page** under an answer. Reloading or changing the URL turns it off. Other tabs stay off until you enable them.

## Find a word again

Open **Word history** in the toolbar popup, even when Margin is off. Search for a word or a phrase you remember from the definition or examples. Click a word to read it offline.

Margin saves successful **Define** lookups in this Chrome profile. Looking up a word again updates its entry and moves it to the top. The glossary includes two example sentences per word. Margin asks OpenRouter for two examples, though the model can vary its reply.

Use **Remove word** under an entry, or clear the search box and click **Clear history** twice to confirm deletion. Removing the API key keeps your words. Uninstalling the extension removes them.

## What leaves your browser

Selecting text does not make a request. The [built-in glossary](extension/glossary.js) handles familiar terms locally, even with a key. For other selections, clicking the button sends the selected text and explanation instructions to OpenRouter and your chosen model provider. Margin does not add the page URL, title or surrounding text. For ambiguous words, select the sentence to give the model context.

NVIDIA says it logs requests to the free endpoint. Avoid sending personal details, secrets or private source code. Check model answers against the original documentation before relying on them.

Margin stores your key, model and word history in local Chrome extension storage. Margin does not encrypt this storage. It stays out of page scripts and Chrome sync. Open **OpenRouter settings** and click **Remove key** to delete the saved key. Margin skips history for incognito lookups, explanations and summaries. It does not save page addresses.

## Compatibility

Chrome 120 or newer. Margin works with selectable text on regular HTTP and HTTPS pages in the main frame. It skips text fields and common code editors. Chrome's internal pages, the Chrome Web Store, built-in PDF viewer and embedded frames are outside its scope.

## Test locally

No build is required. The request tests use Node.js 22.12 or newer. The browser tests use Python 3.10 or newer and Playwright.

```sh
node --test tests/router.test.mjs
python -m pip install playwright==1.65.2
python -m playwright install chromium
python tests/browser.py
```

The browser test loads a temporary copy in an isolated Chromium profile. It serves a local sample at a permitted origin and opens the popup as a separate tab. The default run simulates OpenRouter in that copy. To test the real free model with invented sample text, set `OPENROUTER_API_KEY` in your environment and run `python tests/browser.py --live`. This uses the unmodified extension and counts against your free quota.
