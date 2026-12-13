import { DEFAULTS, pin, propertyKey, host, isGoogle } from './lib.js';

const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
const url = q.get('url') || '';
if (!url.startsWith('https://') || !isGoogle(url)) throw new Error('Not a Google link: ' + url);

const cfg = (await chrome.storage.local.get('config')).config || DEFAULTS;
const tabId = (await chrome.tabs.getCurrent()).id;
const suggest = (q.get('suggest') || '').split(',').filter(Boolean);
const { key, specific } = propertyKey(url);

$('where').textContent = host(url) + (specific ? ' · ' + key : '');
$('ctx').textContent = q.get('ctx') ? `Context: ${q.get('ctx')} (from ${q.get('via')})` : `From ${q.get('via')}`;
$('key').textContent = key;
$('remember').checked = specific; // remembering a whole host (e.g. all of Gmail) is opt-in

cfg.accounts.forEach((email, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'acct' + (suggest.includes(email) ? ' suggested' : '');
  b.innerHTML = '<span class="n"></span><span class="e"></span>';
  b.querySelector('.n').textContent = i < 9 ? i + 1 : '';
  b.querySelector('.e').textContent = email;
  if (suggest.includes(email)) b.insertAdjacentHTML('beforeend', '<span class="star" aria-label="suggested">★</span>');
  b.onclick = () => pick(email);
  const li = document.createElement('li');
  li.append(b);
  $('list').append(li);
});
($('list').querySelector('.suggested') || $('list').querySelector('button')).focus();

$('skip').onclick = skip;
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') return skip();
  const n = Number(e.key);
  if (n >= 1 && n <= 9 && cfg.accounts[n - 1] && !e.metaKey && !e.ctrlKey) pick(cfg.accounts[n - 1]);
});

async function pick(email) {
  if ($('remember').checked) {
    const rules = cfg.rules.replace(/\n*$/, '\n') + `${key} => ${email}\n`;
    await chrome.storage.local.set({ config: { ...cfg, rules } });
  }
  location.replace(pin(url, email));
}

async function skip() {
  await chrome.storage.session.set({ ['bypass:' + tabId]: url });
  location.replace(url);
}
