import { DEFAULTS, category, pin, pinnedEmail, hasAccountIndex, isGoogle, host, matchRule,
  agencyByTitle, agencyByName, agencyByEmail, agencyBySite } from './lib.js';

const S = chrome.storage.session;
const LOOP_MS = 4000; // after we redirect a tab, ignore Google's own follow-up redirects on that host for this long

const loadConfig = async () => (await chrome.storage.local.get('config')).config || DEFAULTS;
const getTab = (id) => (id == null || id < 0 ? null : chrome.tabs.get(id).catch(() => null));
const pickerUrl = (p) => chrome.runtime.getURL('picker.html') + '?' + new URLSearchParams(p);

chrome.webNavigation.onBeforeNavigate.addListener((d) => {
  if (d.frameId !== 0 || d.tabId < 0 || d.documentLifecycle === 'prerender') return;
  handle(d.tabId, d.url).catch((e) => console.warn('account-picker:', e));
});

chrome.runtime.onInstalled.addListener(({ reason }) => { if (reason === 'install') chrome.runtime.openOptionsPage(); });

// Toolbar button: on a Google page, show the chooser for it; anywhere else, or before setup, open the settings.
chrome.action.onClicked.addListener(async (tab) => {
  if (!isGoogle(tab.url) || !(await loadConfig()).accounts.length) return chrome.runtime.openOptionsPage();
  chrome.tabs.update(tab.id, { url: pickerUrl({ url: tab.url, via: 'the toolbar button' }) });
});

// Last two pages each tab loaded, so a fast-loading new page can't hide the page the link was clicked on.
chrome.webNavigation.onCommitted.addListener((d) => {
  if (d.frameId !== 0 || d.tabId < 0) return;
  const k = 'pages:' + d.tabId;
  S.get(k).then((s) => S.set({ [k]: [...(s[k] || []).slice(-1), d.url] }));
  // "start_page" is how Chrome reports a link handed over by another app. Checked here, not in onBeforeNavigate,
  // because only a committed page has a transition type; it also catches tracking links that redirect to Google.
  if (d.transitionType === 'start_page') handle(d.tabId, d.url, true).catch((e) => console.warn('account-picker:', e));
});

chrome.tabs.onRemoved.addListener((id) => S.remove(['agency:' + id, 'last:' + id, 'bypass:' + id, 'pages:' + id]));

async function handle(tabId, url, fromOtherApp = false) {
  const cat = category(url);
  if (!cat) return;
  const cfg = await loadConfig();
  if (!cfg.accounts.length) return; // not set up yet

  const pinned = pinnedEmail(url);
  if (pinned) { // already pinned: just note the tab's agency for links opened from it later
    const a = agencyByEmail(cfg, pinned);
    if (a) await S.set({ ['agency:' + tabId]: a.name });
    return;
  }
  const s = await S.get(['bypass:' + tabId, 'last:' + tabId, 'pages:' + tabId]);
  if (s['bypass:' + tabId] === url) return S.remove('bypass:' + tabId); // "open unchanged" from the chooser
  const last = s['last:' + tabId];
  if (last && last.host === host(url) && Date.now() - last.t < LOOP_MS) return;

  const tab = await getTab(tabId);
  if (!tab) return;
  // The page the link was clicked on: the page this tab showed before (a new tab page counts:
  // nothing was clicked elsewhere), or else the tab that opened this one.
  const prev = (s['pages:' + tabId] || []).findLast((p) => p !== url && /^(https?|chrome):/.test(p));
  const source = prev ? { ...tab, url: prev } : await getTab(tab.openerTabId);
  const bookmarks = await chrome.bookmarks.search({ url }).catch(() => []);
  // Links clicked inside Google already carry the right account for this profile. Bookmarks are never "inside Google".
  if (!bookmarks.length && source && isGoogle(source.url) && (hasAccountIndex(url) ||
      host(source.url) === host(url) || host(source.url) === 'accounts.google.com')) return;

  // Docs, Sheets and Slides pick an account with access by themselves, so another app's link to one isn't worth asking about.
  const ask = fromOtherApp && host(url) !== 'docs.google.com';
  const ctx = await detect(cfg, url, tab, source, bookmarks) || (ask && { agencies: [], via: 'another app' });
  if (!ctx) return; // no context: leave the link alone

  const email = ctx.email || (ctx.agencies.length === 1 && ctx.agencies[0][cat]);
  if (email) {
    await S.set({ ['last:' + tabId]: { host: host(url), t: Date.now() } });
    return chrome.tabs.update(tabId, { url: pin(url, email) });
  }
  const suggest = ctx.agencies.flatMap((a) => (a[cat] ? [a[cat]] : [a.data, a.work])).filter(Boolean);
  chrome.tabs.update(tabId, { url: pickerUrl({
    url, via: ctx.via, ctx: ctx.agencies.map((a) => a.name).join(' or '), suggest: [...new Set(suggest)].join(','),
  }) });
}

// Checks in the order the user chose; first match wins. Returns {email, via} | {agencies, via} | null.
async function detect(cfg, url, tab, source, bookmarks) {
  // 1. Rule list
  const r = matchRule(url, cfg.rules);
  if (r.includes('@')) return { email: r.toLowerCase(), via: 'rule' };
  if (agencyByName(cfg, r)) return { agencies: [agencyByName(cfg, r)], via: 'rule' };

  // 2. Bookmark folder: nearest agency folder above every bookmark with exactly this URL.
  const found = new Set();
  for (const b of bookmarks) {
    for (let id = b.parentId; id;) {
      const [f] = await chrome.bookmarks.get(id);
      const a = agencyByTitle(cfg, f.title);
      if (a) { found.add(a); break; }
      id = f.parentId;
    }
  }
  if (found.size) return { agencies: [...found], via: 'bookmark folder' };

  // 3. Tab group of this tab, else of the tab it was opened from.
  for (const t of [tab, source]) {
    if (!t || t.groupId == null || t.groupId < 0) continue;
    const g = await chrome.tabGroups.get(t.groupId).catch(() => null);
    const a = g && agencyByTitle(cfg, g.title);
    if (a) return { agencies: [a], via: 'tab group' };
  }

  // 4. Page clicked from: a tab we already placed, an account email in its title (Gmail), or a listed site.
  if (source) {
    const name = (await S.get('agency:' + source.id))['agency:' + source.id];
    const title = (source.title || '').toLowerCase();
    const a = agencyByName(cfg, name)
      || cfg.agencies.find((ag) => [ag.data, ag.work].some((e) => e && title.includes(e)))
      || agencyBySite(cfg, source.url);
    if (a) return { agencies: [a], via: 'page you clicked from' };
  }
  return null;
}
