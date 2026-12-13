import { DEFAULTS, validateConfig, agencyByTitle } from './lib.js';

const $ = (id) => document.getElementById(id);
const status = (msg, error) => { $('status').textContent = msg; $('status').toggleAttribute('data-error', !!error); };
const list = (s) => s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
const field = (card, name) => card.querySelector(`[name=${name}]`);

// Options are the accounts typed above; a saved choice that is no longer listed stays, so nothing changes silently.
function fillSelect(sel, value) {
  const emails = [...new Set([...list($('accounts').value), value].filter(Boolean))];
  sel.replaceChildren(new Option('Ask me', ''), ...emails.map((e) => new Option(e, e)));
  sel.value = value || '';
}

function addGroup(a = { name: '', aliases: [], sites: [], data: '', work: '' }) {
  const card = $('group').content.firstElementChild.cloneNode(true);
  card.dataset.name = a.name; // kept while it's still one of the names, so rules that say "=> Acme" keep working
  field(card, 'aliases').value = a.aliases.join(', ');
  field(card, 'sites').value = a.sites.join(', ');
  fillSelect(field(card, 'data'), a.data);
  fillSelect(field(card, 'work'), a.work);
  const title = () => { card.querySelector('legend').textContent = list(field(card, 'aliases').value)[0] || 'New group'; };
  field(card, 'aliases').addEventListener('input', () => { title(); showOpenGroups(); });
  card.querySelector('.remove').onclick = () => { card.remove(); showOpenGroups(); };
  title();
  $('groups').append(card);
  return card;
}

const readForm = () => ({
  accounts: list($('accounts').value),
  agencies: [...$('groups').children].map((card) => {
    const aliases = list(field(card, 'aliases').value);
    return {
      name: aliases.includes(card.dataset.name) ? card.dataset.name : aliases[0] || '',
      aliases, sites: list(field(card, 'sites').value), data: field(card, 'data').value, work: field(card, 'work').value,
    };
  }),
  rules: $('rules').value,
});

// Open tab groups that no card covers yet get a button that adds one for them.
async function showOpenGroups() {
  const titles = [...new Set((await chrome.tabGroups.query({})).map((g) => g.title).filter(Boolean))];
  const form = readForm();
  $('open').replaceChildren(...(titles.length ? ['Your open tab groups: '] : []), ...titles.map((t) => {
    if (agencyByTitle(form, t)) return Object.assign(document.createElement('span'), { className: 'chip', textContent: t + ' ✓' });
    return Object.assign(document.createElement('button'), {
      type: 'button', textContent: '+ ' + t,
      onclick: () => { field(addGroup({ name: t, aliases: [t], sites: [], data: '', work: '' }), 'data').focus(); showOpenGroups(); },
    });
  }));
}

function show(c) {
  $('accounts').value = c.accounts.join('\n');
  $('rules').value = c.rules;
  $('groups').replaceChildren();
  c.agencies.forEach((a) => addGroup(a));
  showOpenGroups();
}

show((await chrome.storage.local.get('config')).config || DEFAULTS);

$('accounts').addEventListener('input', () => document.querySelectorAll('#groups select').forEach((s) => fillSelect(s, s.value)));
$('add').onclick = () => field(addGroup(), 'aliases').focus();
$('save').onclick = async () => {
  try {
    const c = readForm();
    validateConfig(c);
    await chrome.storage.local.set({ config: c });
    status('Saved.');
  } catch (e) {
    status(e.message, true);
  }
};
// Export/Import move settings between Chrome profiles, or from a "Load unpacked" copy to the Web Store one.
$('export').onclick = () => Object.assign(document.createElement('a'), {
  href: URL.createObjectURL(new Blob([JSON.stringify(readForm(), null, 2)], { type: 'application/json' })),
  download: 'account-picker-settings.json',
}).click();
$('import').onclick = () => $('file').click();
$('file').onchange = async () => {
  try {
    const c = JSON.parse(await $('file').files[0].text());
    validateConfig(c);
    show(c);
    status('Imported. Save to keep it.');
  } catch (e) {
    status('Not a settings file: ' + e.message, true);
  }
  $('file').value = '';
};
