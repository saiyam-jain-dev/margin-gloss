"""End-to-end tests. Use --live to send only invented text to the free model."""
import json
import os
from pathlib import Path
import shutil
import sys
import tempfile
import time

from playwright.sync_api import sync_playwright, expect

LIVE = "--live" in sys.argv
ROOT = Path(__file__).resolve().parents[1]
SHOTS = os.environ.get("MARGIN_SHOTS")
# Serve the sample locally at an already permitted origin. This lets a separate
# popup tab exercise the unmodified manifest without a toolbar gesture.
URL = "https://openrouter.ai/guide"
DOC = """
<!doctype html>
<title>Retrying a request</title>
<style>
body{padding:48px 56px;color:#293343;background:#fff;font:18px/1.65 "Segoe UI",sans-serif}
main{max-width:670px;margin:auto}
h1{font:600 32px/1.2 "Segoe UI";margin:0 0 20px}
code{font:16px/1.5 Consolas;background:#f5f6f7;padding:8px}
aside{margin-top:260px}
</style>
<main>
<h1>Retrying a request</h1>
<p>Use an <span id="word">idempotent</span> operation when the client needs to retry a request.</p>
<p id="sentence">The client waits two seconds before it tries again.</p>
<p>Set a <span id="other">threshold</span> to limit the number of attempts.</p>
<code>const delay = retries * 1000</code>
<aside><div contenteditable="true">editable</div><input value="private"><textarea hidden>secret</textarea></aside>
<article>""" + ("Each request has a unique ID. Reuse that ID for every retry. " * 150) + """Last instruction.</article>
</main>"""


def shot(name, page, **options):
    if SHOTS:
        page.screenshot(path=str(Path(SHOTS) / (name + ".png")), **options)


def run(context):
    worker = (context.service_workers or [context.wait_for_event("serviceworker")])[0]
    popup_url = worker.url.replace("worker.js", "popup.html")
    tab = context.pages[0]
    errors = []
    tab.on("pageerror", lambda err: errors.append(str(err)))
    tab.route(URL + "**", lambda route: route.fulfill(body=DOC, content_type="text/html"))
    tab.goto(URL)
    popup = context.new_page()
    popup.on("pageerror", lambda err: errors.append(str(err)))
    switch = popup.get_by_role("switch")

    def open_toolbar():
        tab.bring_to_front()
        popup.goto(popup_url)
        expect(switch).to_be_enabled()

    def toggle(on):
        switch.click()
        expect(switch).to_be_checked(checked=on)
        tab.bring_to_front()

    cdp = context.new_cdp_session(tab)
    def nodes():
        return cdp.send("Accessibility.getFullAXTree")["nodes"]

    def names():
        return [n.get("name", {}).get("value") for n in nodes() if not n["ignored"]]

    def wait_for(name, timeout=4):
        start = time.monotonic()
        while time.monotonic() - start < timeout:
            if name in names():
                return
            tab.wait_for_timeout(60)
        raise AssertionError(f"Missing {name}. Visible text: {str(names())[:650]}")

    def click(name):
        wait_for(name)
        item = next(n for n in nodes() if n.get("name", {}).get("value") == name
                    and n["role"]["value"] == "button")
        quad = cdp.send("DOM.getBoxModel", {"backendNodeId": item["backendDOMNodeId"]})["model"]["border"]
        x, y = (quad[0] + quad[4]) / 2, (quad[1] + quad[5]) / 2
        assert 0 < x < tab.viewport_size["width"] and 0 < y < tab.viewport_size["height"]
        tab.mouse.click(x, y)

    def quiet():
        tab.wait_for_timeout(260)
        assert not set(names()).intersection(["Define", "Explain", "Summarize", "Close"])

    def drag(selector):
        node = tab.locator(selector)
        rect = node.bounding_box()
        y = rect["y"] + rect["height"] / 2
        tab.mouse.move(rect["x"] + 2, y)
        tab.mouse.down()
        tab.mouse.move(rect["x"] + rect["width"] - 2, y, steps=8)
        tab.mouse.up()

    open_toolbar()
    expect(switch).not_to_be_checked()
    tab.locator("#word").dblclick()
    quiet()
    toggle(True)
    second = context.new_page()
    second.route(URL, lambda route: route.fulfill(body=DOC, content_type="text/html"))
    second.goto(URL)
    second.locator("#word").dblclick()
    second.wait_for_timeout(300)
    assert "Define" not in second.locator("body").aria_snapshot()
    second.close()
    tab.bring_to_front()
    tab.locator("#word").dblclick()
    wait_for("Define")
    shot("selection", tab, clip={"x": 0, "y": 32, "width": 820, "height": 420})
    click("Define")
    wait_for("Built-in glossary")
    assert any(str(n).startswith("Repeating the same operation") for n in names())
    shot("definition", tab, clip={"x": 0, "y": 32, "width": 820, "height": 420})
    tab.keyboard.press("Escape")
    quiet()
    drag("#sentence")
    click("Explain")
    wait_for("Open Margin in the toolbar and add your OpenRouter key for this selection.")
    click("Close")
    quiet()
    print("PASS default off, double-click, glossary, Escape, drag and missing key")
    open_toolbar()
    expect(switch).to_be_checked()
    if SHOTS:
        popup.emulate_media(reduced_motion="reduce")
        popup.locator("body").screenshot(path=str(Path(SHOTS) / "popup.png"))
    popup.locator("summary").click()
    if SHOTS:
        popup.locator("body").screenshot(path=str(Path(SHOTS) / "settings.png"))
    popup.locator("#key").fill(os.environ["OPENROUTER_API_KEY"] if LIVE else "sk-or-test-only")
    popup.get_by_text("Save settings").click()
    expect(popup.get_by_role("status").last).to_contain_text("Saved.")
    popup.locator("summary").click()
    toggle(False)
    submitted = []
    def reply(route):
        submitted.append(route.request.post_data_json["messages"][-1]["content"])
        route.fulfill(json={"choices": [{"message": {"content": "Retry a request safely.\n\nReuse the same ID."}}]})
    if not LIVE:
        context.route("https://openrouter.ai/api/v1/chat/completions", reply)
    with context.expect_page(timeout=8000) as opened:
        popup.get_by_text("Summarize this page").click()
    window = opened.value
    expect(window.locator("footer")).to_be_visible(timeout=50000 if LIVE else 5000)
    if not LIVE:
        assert len(submitted) == 1
        assert "Retrying a request" in submitted[0] and "Last instruction." in submitted[0]
        assert not any(t in submitted[0] for t in ["private", "editable", "secret", URL])
        expect(window.locator("article")).to_contain_text("Reuse the same ID.")
        context.unroute("https://openrouter.ai/api/v1/chat/completions", reply)
    if SHOTS:
        shot("summary", window)
    window.get_by_text("Close", exact=True).click()
    open_toolbar()
    expect(switch).not_to_be_checked()
    toggle(True)
    print("PASS one-time page summary with selection tools off")
    popup.goto("about:blank")
    tab.bring_to_front()

    def requests():
        return worker.evaluate("globalThis.calls")

    def ask(action, expected):
        click(action)
        wait_for("OpenRouter", 32 if LIVE else 5)
        if LIVE:
            answers = [n for n in names() if isinstance(n, str) and n not in DOC
                       and 30 < len(n) < 1800 and not n.startswith("Each request")]
            assert answers
            print("LIVE", action, answers[0][:220].encode("ascii", errors="replace").decode())
        else:
            assert any(str(n).startswith("A short explanation.") for n in names())
            call = requests()[-1]
            assert call["url"] == "https://openrouter.ai/api/v1/chat/completions"
            assert call["body"]["messages"][1]["content"] == expected
            assert URL not in json.dumps(call)
            assert call["body"]["model"] == "nvidia/nemotron-3.5-lightning:free"
        click("Close")

    tab.locator("#other").dblclick()
    wait_for("Define")
    tab.keyboard.press("Control+c")
    quiet()
    tab.locator("input").dblclick()
    quiet()
    tab.locator("[contenteditable]").dblclick()
    quiet()
    tab.locator("#other").dblclick()
    wait_for("Define")
    if not LIVE:
        assert requests() == []
    ask("Define", "threshold")
    drag("code")
    ask("Explain", "const delay = retries * 1000")
    tab.keyboard.press("Control+a")
    selected = tab.evaluate("getSelection().toString().trim()")
    assert "Retrying a request" in selected and "Last instruction." in selected
    ask("Summarize", selected)
    tab.mouse.click(20, 20)
    if not LIVE:
        assert len(requests()) == 3
        worker.evaluate("globalThis.statusCode = 429")
        drag("#sentence")
        click("Explain")
        wait_for("OpenRouter hit a rate limit. Wait a minute and try again.")
        click("Close")
        worker.evaluate("globalThis.statusCode = 200")
        tab.locator("#other").dblclick()
        wait_for("Define")
        tab.evaluate("getSelection().removeAllRanges()")
        click("Define")
        quiet()
        assert len(requests()) == 4
        tab.locator("article").evaluate("node => node.textContent = 'data '.repeat(25000)")
        tab.keyboard.press("Control+a")
        click("Summarize")
        wait_for("Select up to 120,000 characters at a time.")
        click("Close")
        assert len(requests()) == 4
    print("PASS copy, editors, word, code, long passage and provider response")
    tab.locator("#word").dblclick()
    click("Define")
    click("Turn off for this page")
    tab.locator("#word").dblclick()
    quiet()
    open_toolbar()
    expect(switch).not_to_be_checked()
    toggle(True)
    tab.evaluate("history.pushState({}, '', '/guide/next')")
    tab.locator("#word").dblclick()
    quiet()
    open_toolbar()
    toggle(True)
    tab.reload()
    tab.locator("#word").dblclick()
    quiet()
    open_toolbar()
    toggle(True)
    toggle(False)
    tab.locator("#word").dblclick()
    quiet()
    popup.locator("summary").click()
    popup.get_by_text("Remove key").click()
    expect(popup.get_by_text("Key removed.", exact=False)).to_be_visible()
    open_toolbar()
    expect(switch).not_to_be_checked()
    popup.get_by_text("Word history", exact=True).click()
    rows = popup.locator("#entries summary")
    expect(rows).to_have_text(["idempotent", "threshold"])
    rows.first.click()
    expect(popup.locator("details[open] blockquote")).to_have_count(2)
    expect(popup.locator("#entries")).to_contain_text("payment request")
    if SHOTS:
        popup.locator("body").screenshot(path=str(Path(SHOTS) / "history.png"))
    search = popup.get_by_role("searchbox")
    search.fill("REPeating")
    expect(rows).to_have_text(["idempotent"])
    search.fill("thresh")
    expect(rows).to_have_text(["threshold"])
    rows.first.click()
    expect(popup.locator("details[open] blockquote")).to_have_count(2)
    popup.get_by_text("Remove word").click()
    expect(rows).to_have_count(0)
    search.fill("")
    expect(rows).to_have_text(["idempotent"])
    popup.get_by_text("Clear history").click()
    expect(rows).to_have_count(1)
    popup.get_by_text("Delete all words?").click()
    expect(rows).to_have_count(0)
    popup.get_by_text("Back", exact=True).click()
    expect(switch).not_to_be_checked()
    if not LIVE:
        assert len(requests()) == 4
    print("PASS offline history, deduplication, examples, search, removal and clear")
    assert not errors, errors
    print("PASS inline off, route change, reload, toolbar off and key removal")


with tempfile.TemporaryDirectory() as temp, sync_playwright() as playwright:
    ext = Path(temp) / "extension"
    shutil.copytree(ROOT / "extension", ext)
    if not LIVE:
        with (ext / "worker.js").open("a", encoding="utf-8") as js:
            js.write("""
globalThis.calls = [];
globalThis.statusCode = 200;
globalThis.fetch = async (url, options) => {
  calls.push({url, body: JSON.parse(options.body)});
  const content = calls.at(-1).body.messages[1].content === 'threshold'
    ? 'A short explanation. Example: We crossed the threshold.\\nExample: Set a lower threshold.'
    : 'A short explanation.';
  return Response.json({choices:[{message:{content}}]}, {status:statusCode});
};
""")
    browser = playwright.chromium.launch_persistent_context(
        "", channel="chromium", headless=True, viewport={"width": 820, "height": 760},
        args=[f"--disable-extensions-except={ext}", f"--load-extension={ext}"])
    try:
        run(browser)
    finally:
        browser.close()
