# Margin

Double-click a word on a web page to see what it means and how to use it. Margin saves the definition and examples in **Word history** so you can find them later.

![Margin explaining the word idempotent](docs/definition.png)

Grammarly and other writing tools charge for some features. Margin is free and open source. It has no subscription. The built-in dictionary covers 46 common terms offline. For everything else, Margin uses OpenRouter with a free model by default. You can choose a paid model.

## Install in Chrome

Margin isn't on the Chrome Web Store yet. [Try the demo and follow the illustrated setup guide](https://saiyam-jain-dev.github.io/margin-gloss/).

1. [Download Margin](https://saiyam-jain-dev.github.io/margin-gloss/#download) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the unzipped folder containing **manifest.json**.
4. Pin Margin to your toolbar.

## Add your OpenRouter key

[Get a key from OpenRouter](https://openrouter.ai/settings/keys). Click Margin in the toolbar, open **Set up OpenRouter**, paste it into **OpenRouter API key** and click **Save settings**.

## While you read

Click **Summarize this page** for a short explanation in a separate window. You can leave the page switch off.

Turn on **Use on this page** when you want help with a word, a paragraph or some code. Select the text and click the button below it. Copying dismisses the button. Reloading the page turns Margin off.

Your key and word history stay in this Chrome profile. For online lookups, Margin sends your selection to OpenRouter and the model provider. A page summary sends the readable page text instead. The free NVIDIA model logs requests, so skip private pages and confidential code.

## Make your own version

Anyone can use, change and share Margin under the [MIT license](LICENSE). Keep the license with your copy. You can submit your own version to the Chrome Web Store if it meets [Google's rules](https://developer.chrome.com/docs/webstore/program-policies/).

## Contributors

- [Saiyam Jain](https://github.com/saiyam-jain-dev)
- [Pallavi Singh](https://github.com/Pallavi-Singh)
