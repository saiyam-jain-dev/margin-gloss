const byId = id => document.getElementById(id);
const terms = document.querySelectorAll('.term');
const definitions = [
  byId('note').querySelector('p').textContent,
  'A place to keep a copy of data so you can get it faster next time. A browser can keep images in its cache.',
  'The time you wait for a response. High latency can make a button feel slow after you click it.'
];
terms.forEach((button, index) => {
  button.addEventListener('click', () => {
    terms.forEach(term => term.setAttribute('aria-pressed', String(term === button)));
    byId('note').querySelector('h3').textContent = button.textContent;
    byId('note').querySelector('p').textContent = definitions[index];
  });
});

const steps = document.querySelectorAll('.steps details');
const pictures = document.querySelectorAll('.figure > :not(p)');
const captions = [
  'Choose the folder that contains manifest.json',
  'Developer mode is at the top right',
  'Load unpacked is at the top left',
  'Turn on the switch when you want help with selected text'
];
function showStep(index) {
  pictures.forEach((picture, i) => { picture.hidden = i !== [0, 1, 1, 2][index]; });
  byId('caption').textContent = captions[index];
}
steps.forEach((step, index) => step.addEventListener('toggle', () => {
  if (step.open) showStep(index);
}));

const copy = byId('copy');
copy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText('chrome://extensions');
    copy.textContent = 'Copied';
    setTimeout(() => { copy.textContent = 'Copy'; }, 2400);
  } catch {
    const range = document.createRange();
    range.selectNodeContents(copy.previousElementSibling);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    copy.textContent = 'Ctrl+C';
  }
});

const download = byId('download');
download.addEventListener('click', () => {
  byId('progress').textContent = 'When the ZIP finishes downloading, start with step 1.';
  steps[0].open = true;
  byId('install').scrollIntoView();
});

async function latest() {
  const repo = 'saiyam-jain-dev/margin-gloss';
  const response = await fetch('https://api.github.com/repos/' + repo + '/releases/latest', {
    credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(5000)
  });
  if (!response.ok) return;
  const release = await response.json();
  if (!/^v\d+\.\d+\.\d+$/.test(release.tag_name)) return;
  const name = 'Margin-' + release.tag_name.slice(1) + '.zip';
  const url = 'https://github.com/' + repo + '/releases/download/' + release.tag_name + '/' + name;
  if (!release.assets.some(asset => asset.browser_download_url === url && asset.state === 'uploaded')) return;
  download.href = url;
  byId('version').textContent = release.tag_name;
}
latest().catch(() => { /* Keep the release linked in the HTML when offline or rate-limited. */ });
