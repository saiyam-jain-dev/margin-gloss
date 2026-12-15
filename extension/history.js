const byId = id => document.getElementById(id);
const historyButton = byId('history');
const words = byId('words');
const search = byId('search');
const entries = byId('entries');
const clear = byId('clear');
const count = byId('count');
let saved = [];

function append(parent, tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
}

function render() {
  const query = search.value.trim().toLowerCase();
  const matches = saved.filter(([, item]) =>
    [item.word, item.meaning, ...item.examples].some(s => s.toLowerCase().includes(query)));
  entries.replaceChildren();
  clear.hidden = !saved.length || Boolean(query);
  clear.textContent = 'Clear history';
  count.textContent = saved.length + (saved.length === 1 ? ' word' : ' words') + ' saved locally';
  if (!matches.length) {
    append(entries, 'p', saved.length ? 'No matching words.' : 'Choose Define on a page to save your first word here.');
  }
  for (const [key, item] of matches) {
    const row = append(entries, 'details', '');
    row.name = 'saved-word';
    const title = append(row, 'summary', '');
    append(title, 'span', item.word);
    append(title, 'span', '').className = 'chevron';
    append(row, 'p', item.meaning);
    for (const sentence of item.examples) append(row, 'blockquote', sentence);
    const remove = append(row, 'button', 'Remove word');
    remove.addEventListener('click', () => removeWords([key]));
  }
}

async function load() {
  try {
    const data = await chrome.storage.local.get(null);
    saved = Object.entries(data).filter(([key]) => key.startsWith('word:'))
      .sort((a, b) => b[1].time - a[1].time);
    render();
  } catch {
    count.textContent = 'Could not load history.';
  }
}

async function removeWords(keys) {
  try {
    await chrome.storage.local.remove(keys);
    await load();
  } catch {
    count.textContent = 'Could not delete. Try again.';
  }
}

historyButton.addEventListener('click', () => {
  const opening = words.hidden;
  words.hidden = !opening;
  byId('home').hidden = opening;
  historyButton.textContent = opening ? 'Back' : 'Word history';
  document.querySelector('h1').textContent = opening ? 'Word history' : 'Margin';
  if (opening) {
    search.value = '';
    search.focus();
    load();
  }
});
search.addEventListener('input', render);
clear.addEventListener('click', () => {
  if (clear.textContent === 'Clear history') clear.textContent = 'Delete all words?';
  else removeWords(saved.map(([key]) => key));
});
