// Pure helpers shared by background.js, picker.js, options.js and test.mjs (no chrome.* here).

export const DEFAULTS = {
  accounts: [], // order = number keys 1–9 in the chooser
  // Each group: aliases are matched as whole words against bookmark folder and tab group titles,
  // sites are hosts of pages you click links on, data/work is the account per kind of Google app.
  // { name: 'Acme', aliases: ['Acme'], sites: ['acme.com'], data: 'you@acme.com', work: 'you@acme.com' }
  agencies: [],
  rules: [
    '# One rule per line: URL fragment => account email or group name. First match wins.',
    '# A fragment matches as a whole token, so p12345678 does not match p123456789.',
    '# p123456789 => you@example.com          (GA4 property)',
    '# sc-domain:example.com => Acme           (Search Console)',
    '# ocid=1234567 => you@example.com        (Google Ads)',
    '',
  ].join('\n'),
};

const DATA_HOSTS = ['analytics.google.com', 'tagmanager.google.com', 'tagassistant.google.com', 'ads.google.com',
  'lookerstudio.google.com', 'datastudio.google.com', 'business.google.com', 'merchants.google.com',
  'marketingplatform.google.com', 'console.cloud.google.com'];
const WORK_HOSTS = ['mail.google.com', 'calendar.google.com', 'drive.google.com', 'docs.google.com', 'meet.google.com',
  'chat.google.com', 'contacts.google.com', 'keep.google.com', 'sites.google.com', 'script.google.com', 'admin.google.com'];

const parse = (url) => { try { return new URL(url); } catch { return null; } };
export const host = (url) => parse(url)?.hostname || '';
export const isGoogle = (url) => /(^|\.)google\.com$/.test(host(url));

// 'data' | 'work' | null. null = not a Google app this extension handles.
export function category(url) {
  const u = parse(url);
  if (!u || u.protocol !== 'https:') return null;
  if (DATA_HOSTS.includes(u.hostname)) return 'data';
  if (u.hostname === 'search.google.com' && u.pathname.includes('/search-console')) return 'data';
  if (WORK_HOSTS.includes(u.hostname)) return 'work';
  return null;
}

// The email the link is already pinned to via authuser=<email>, or ''.
export function pinnedEmail(url) {
  const v = parse(url)?.searchParams.get('authuser') || '';
  return v.includes('@') ? v.toLowerCase() : '';
}

// The link names an account by sign-in order (authuser=N or /u/N/).
export const hasAccountIndex = (url) => {
  const u = parse(url);
  return !!u && (u.searchParams.has('authuser') || /\/u\/\d+(\/|$)/.test(u.pathname));
};

// Pin a Google link to an account: drop /u/N, set authuser=<email>.
export function pin(url, email) {
  const u = new URL(url);
  u.pathname = u.pathname.replace(/\/u\/\d+(?=\/|$)/, '') || '/';
  u.searchParams.delete('authuser');
  // shortcut: __u/euid are the Ads user ids of whoever made the link; dropped so they can't fight authuser. Untested.
  if (u.hostname === 'ads.google.com') { u.searchParams.delete('__u'); u.searchParams.delete('euid'); }
  u.searchParams.set('authuser', email);
  return u.href;
}

// The most specific id in the link, used for "Remember" rules. specific=false means it fell back to the host.
export function propertyKey(url) {
  const u = new URL(url);
  const path = decodeSafe(u.pathname + u.hash);
  const rid = u.searchParams.get('resource_id');
  let m;
  if (rid) return { key: rid, specific: true };
  if (u.hostname === 'analytics.google.com' && (m = path.match(/p(\d{6,})/))) return { key: 'p' + m[1], specific: true };
  if ((m = path.match(/containers\/(\d+)/))) return { key: 'containers/' + m[1], specific: true };
  for (const p of ['ocid', '__c']) if (u.searchParams.get(p)) return { key: `${p}=${u.searchParams.get(p)}`, specific: true };
  if ((m = path.match(/\/reporting\/([\w-]+)/))) return { key: 'reporting/' + m[1], specific: true };
  if ((m = path.match(/\/(?:d|folders)\/([\w-]{20,})/))) return { key: m[1], specific: true };
  return { key: u.hostname, specific: false };
}

function decodeSafe(s) { try { return decodeURIComponent(s); } catch { return s; } }
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const tokenRe = (frag) => new RegExp(`(^|[^a-z0-9])${esc(frag.toLowerCase())}($|[^a-z0-9])`);

// First rule whose fragment appears in the (decoded) URL as a whole token. Returns its right-hand side or ''.
export function matchRule(url, rulesText) {
  const hay = decodeSafe(url).toLowerCase();
  for (const line of (rulesText || '').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#') || !t.includes('=>')) continue;
    const i = t.lastIndexOf('=>');
    const frag = t.slice(0, i).trim(), target = t.slice(i + 2).trim();
    if (frag && target && tokenRe(frag).test(hay)) return target;
  }
  return '';
}

// Agency whose alias is a whole word in a folder or tab group title.
export const agencyByTitle = (cfg, title) =>
  cfg.agencies.find((a) => a.aliases.some((al) => tokenRe(al).test((title || '').toLowerCase())));
export const agencyByName = (cfg, name) =>
  cfg.agencies.find((a) => a.name.toLowerCase() === (name || '').toLowerCase());
export const agencyByEmail = (cfg, email) =>
  cfg.agencies.find((a) => a.data === email || a.work === email);
export const agencyBySite = (cfg, url) => {
  const h = host(url);
  return h ? cfg.agencies.find((a) => a.sites.some((s) => h === s || h.endsWith('.' + s))) : undefined;
};

// Throws a readable message if an edited config is unusable.
export function validateConfig(cfg) {
  const isEmail = (s) => typeof s === 'string' && /^[^\s@]+@[^\s@]+$/.test(s);
  if (!cfg || !Array.isArray(cfg.accounts) || !cfg.accounts.every(isEmail)) throw new Error('Each account must be an email address, one per line.');
  if (!Array.isArray(cfg.agencies)) throw new Error('"agencies" must be a list.');
  for (const a of cfg.agencies) {
    if (typeof a.name !== 'string' || !a.name) throw new Error('Every group needs at least one name.');
    for (const k of ['aliases', 'sites']) if (!Array.isArray(a[k])) throw new Error(`${a.name}: "${k}" must be a list.`);
    for (const k of ['data', 'work']) if (a[k] && !isEmail(a[k])) throw new Error(`${a.name}: "${k}" must be an email or "".`);
  }
  if (typeof cfg.rules !== 'string') throw new Error('"rules" must be text.');
}
