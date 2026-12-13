// End-to-end check: loads this folder into a throwaway Chrome for Testing profile and drives real navigations.
// DNS is blocked and google.com requests are answered locally, so nothing leaves the machine. Not loaded by Chrome.
// Run: node e2e.mjs   (override CHROME and PUPPETEER_DIR if the paths below have moved)
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { SAMPLE } from './sample-config.mjs';

const EXT = path.dirname(new URL(import.meta.url).pathname);
const HOME = os.homedir();
const CHROME = process.env.CHROME || `${HOME}/.cache/puppeteer/chrome/mac_arm-145.0.7632.77/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const puppeteer = createRequire((process.env.PUPPETEER_DIR || `${HOME}/.npm/_npx/7d92d9a2d2ccc630/node_modules`) + '/')('puppeteer-core');

const KEEP = 'https://keep.google.com/u/1/'; // this and docs.google.com really load (from a local server), for checks that need a committed page
const srv = http.createServer((q, r) => (q.url === '/track' ? r.writeHead(302, { location: KEEP }).end() : r.end('<title>Stand-in site</title>'))).listen(0, '127.0.0.1');
await new Promise((r) => srv.once('listening', r));
const SITE = `http://127.0.0.1:${srv.address().port}/`;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'account-picker-e2e-'));
const pem = path.join(profile, 'stub.pem');
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-subj', '/CN=stub', '-days', '1', '-keyout', pem, '-out', pem + '.crt'], { stdio: 'ignore' });
const tls = https.createServer({ key: fs.readFileSync(pem), cert: fs.readFileSync(pem + '.crt') }, (q, r) => r.end('<title>Stub</title>')).listen(0, '127.0.0.1');
await new Promise((r) => tls.once('listening', r));
const browser = await puppeteer.launch({
  executablePath: CHROME, headless: true, userDataDir: profile, pipe: true, enableExtensions: [EXT],
  args: [`--host-resolver-rules=MAP keep.google.com 127.0.0.1:${tls.address().port}, MAP docs.google.com 127.0.0.1:${tls.address().port}, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1`, '--ignore-certificate-errors', '--no-first-run'],
});
const sw = await (await browser.waitForTarget((t) => t.type() === 'service_worker' && t.url().endsWith('background.js'))).worker();
const ev = (fn, ...a) => sw.evaluate(fn, ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
while (!(await ev(() => !!chrome.bookmarks))) await sleep(200); // extension APIs arrive a moment after the worker starts
await browser.waitForTarget((t) => t.url().endsWith('/options.html')); // opened on install, for setup
// 0. Not set up yet: even a link from another app is left alone, with no empty chooser.
const cdp = await browser.target().createCDPSession();
await cdp.send('Target.createTarget', { url: KEEP });
await sleep(1500);
assert.deepEqual(await ev((u) => chrome.tabs.query({ url: u }).then((x) => x.map((t) => t.url)), KEEP), [KEEP]);
await ev((u) => chrome.tabs.query({ url: u }).then((x) => chrome.tabs.remove(x.map((t) => t.id))), KEEP);
console.log('0 not set up -> unchanged');
await ev((c) => chrome.storage.local.set({ config: c }), SAMPLE);

const tabUrl = (id) => ev((id) => chrome.tabs.get(id).then((t) => t.url || t.pendingUrl || ''), id);
async function settle(id, pred, label) {
  for (let i = 0; i < 40; i++) { const u = await tabUrl(id); if (pred(u)) return u; await sleep(150); }
  throw new Error(`${label}: tab ended on ${await tabUrl(id)}`);
}
const pinnedTo = (email) => (u) => u.includes('authuser=' + encodeURIComponent(email)) && !/\/u\/\d/.test(u);
const newTab = (url) => ev((url) => chrome.tabs.create({ url }).then((t) => t.id), url);
const go = (id, url) => ev((id, url) => chrome.tabs.update(id, { url }), id, url);
const group = (id, title) => ev(async (id, title) => {
  await chrome.tabGroups.update(await chrome.tabs.group({ tabIds: id }), { title });
}, id, title);
const pickerPage = async (frag) => {
  const p = await (await browser.waitForTarget((t) => t.url().includes('/picker.html') && t.url().includes(frag))).page();
  await p.waitForSelector('button.acct');
  return p;
};
let t, u;

// Bookmarks: Google data › Acme › GA. Two Search Console URLs bookmarked in both Acme and Globex.
const GA = 'https://analytics.google.com/analytics/web/?authuser=2#/p111111111/reports';
const GSC = 'https://search.google.com/u/1/search-console?resource_id=sc-domain%3Aclient.com';
const GSC2 = 'https://search.google.com/u/1/search-console?resource_id=sc-domain%3Aother.com';
await ev(async (GA, GSC, GSC2) => {
  const data = await chrome.bookmarks.create({ parentId: '1', title: 'Google data' });
  const acme = await chrome.bookmarks.create({ parentId: data.id, title: 'Acme' });
  const up = await chrome.bookmarks.create({ parentId: data.id, title: 'Globex' });
  for (const [p, url] of [[acme, GA], [acme, GSC], [up, GSC], [acme, GSC2], [up, GSC2]]) await chrome.bookmarks.create({ parentId: p.id, title: 'x', url });
}, GA, GSC, GSC2);

// 1. Bookmark in one agency folder -> that agency's data account; authuser=2 replaced, hash kept.
u = await settle(await newTab(GA), pinnedTo('data@acme.example'), 'bookmark folder');
assert.ok(u.endsWith('#/p111111111/reports'), u);
console.log('1 bookmark folder ->', u);

// 2. Same URL in two groups' folders -> chooser with both data accounts starred; 6 picks data@acme and remembers.
t = await newTab(GSC);
let p = await pickerPage('client.com');
const shown = await p.evaluate(() => ({ ctx: document.getElementById('ctx').textContent, remember: document.getElementById('remember').checked,
  stars: [...document.querySelectorAll('.suggested .e')].map((e) => e.textContent) }));
assert.deepEqual(shown, { ctx: 'Context: Acme or Globex (from bookmark folder)', remember: true, stars: ['data@acme.example', 'reports@globex.example'] });
await p.keyboard.press('6');
console.log('2 chooser, pressed 6 ->', await settle(t, pinnedTo('data@acme.example'), 'chooser pick'));
assert.ok((await ev(() => chrome.storage.local.get('config'))).config.rules.includes('sc-domain:client.com => data@acme.example'));

// 3. Remembered pick -> straight through, no chooser.
console.log('3 remembered ->', await settle(await newTab(GSC), pinnedTo('data@acme.example'), 'remembered'));

// 4. Esc in the chooser -> the link opens unchanged and the chooser does not come back.
t = await newTab(GSC2);
await (await pickerPage('other.com')).keyboard.press('Escape');
await settle(t, (x) => x === GSC2, 'Esc');
await sleep(1200);
assert.equal(await tabUrl(t), GSC2);
console.log('4 Esc -> unchanged');

// 5. Tab group "NW" -> Gmail as the Northwind work account.
t = await newTab('about:blank');
await group(t, 'NW');
await go(t, 'https://mail.google.com/mail/u/0/#inbox');
console.log('5 tab group ->', await settle(t, pinnedTo('me@northwind.example'), 'tab group'));

// 6. Page clicked from: a listed Globex site in this tab -> Drive as the Globex work account.
await ev(async () => { const { config } = await chrome.storage.local.get('config');
  config.agencies.find((a) => a.name === 'Globex').sites.push('127.0.0.1'); await chrome.storage.local.set({ config }); });
t = await newTab(SITE);
await settle(t, (x) => x === SITE, 'site');
await sleep(500);
await go(t, 'https://drive.google.com/drive/u/3/my-drive');
console.log('6 page clicked from ->', await settle(t, pinnedTo('me@globex.example'), 'page clicked from'));

// 7. "NW" group tab showing a Google page: a link with authuser=N is left alone; a link with no account is pinned.
p = await browser.newPage();
await p.goto(SITE + '?seven');
await p.setRequestInterception(true);
p.on('request', (r) => (new URL(r.url()).hostname.endsWith('google.com')
  ? r.respond({ status: 200, contentType: 'text/html', body: '<title>stub</title>' }) : r.continue()));
t = await ev((u) => chrome.tabs.query({ url: u }).then(([tab]) => tab.id), SITE + '?seven');
await group(t, 'NW');
await go(t, 'https://analytics.google.com/analytics/web/?authuser=1');
await settle(t, pinnedTo('analytics@northwind.example'), 'group, from non-Google page');
await sleep(4500); // past the loop guard
const inApp = 'https://tagmanager.google.com/?authuser=1#/home';
await go(t, inApp);
await sleep(1500);
assert.equal(await tabUrl(t), inApp);
console.log('7a from a Google page, link has authuser=1 -> unchanged');
await go(t, 'https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWx/edit');
console.log('7b from a Google page, link has no account ->', await settle(t, pinnedTo('me@northwind.example'), 'no index'));

// 7c. New tab opened while a Google page is in front (it becomes the opener): nothing was clicked on that page, so the group decides.
t = await ev((o) => chrome.tabs.create({ url: 'chrome://newtab/', openerTabId: o }).then((x) => x.id), t);
await sleep(1000);
await group(t, 'Globex');
await go(t, 'https://mail.google.com/mail/u/0/#inbox');
console.log('7c new tab, Google page as opener ->', await settle(t, pinnedTo('me@globex.example'), 'new tab from Google page'));

// 8. No context at all -> unchanged.
const plain = 'https://tagmanager.google.com/#/container/accounts/1/containers/2';
t = await newTab(plain);
await sleep(1500);
assert.equal(await tabUrl(t), plain);
console.log('8 no context -> unchanged');

// 9. Link handed over by another app. Target.createTarget commits as "start_page", as macOS hand-offs to a running Chrome do (checked by hand, Dec 2026).
const fromApp = async (url) => {
  await cdp.send('Target.createTarget', { url });
  const p = await pickerPage('keep.google.com');
  return [p, await p.evaluate(() => chrome.tabs.getCurrent().then((x) => x.id))];
};
[p, t] = await fromApp(SITE + 'track');
assert.equal(await p.$eval('#ctx', (e) => e.textContent), 'From another app');
await p.keyboard.press('7');
console.log('9a other app, via a redirect, pressed 7 ->', await settle(t, pinnedTo('me@globex.example'), 'other app'));
[p, t] = await fromApp(KEEP);
await p.keyboard.press('Escape');
await settle(t, (x) => x === KEEP, 'other app, Esc');
await sleep(1500);
assert.equal(await tabUrl(t), KEEP);
console.log('9b other app, Esc -> unchanged, not asked again');
t = await newTab(KEEP);
await sleep(1500);
assert.equal(await tabUrl(t), KEEP);
console.log('9c same link opened inside Chrome -> unchanged');
const doc = 'https://docs.google.com/document/d/1ZyXwVuTsRqPoNmLkJiHgFeDcBa/edit';
await cdp.send('Target.createTarget', { url: doc });
await sleep(1500);
assert.equal(await ev((u) => chrome.tabs.query({ url: u }).then((x) => x.length), doc), 1);
console.log('9d other app, Docs link -> unchanged');

// 10. Settings page: an open tab group that isn't set up gets a "+" button; pick its account, save, and its links use it.
t = await newTab(SITE + '?ten');
await group(t, 'Client X');
const op = await browser.newPage();
await op.goto(`chrome-extension://${new URL(sw.url()).host}/options.html`);
await op.waitForSelector('#open button');
assert.deepEqual(await op.$$eval('#open button', (b) => b.map((x) => x.textContent)), ['+ Client X']); // NW and Globex are already set up
await op.click('#open button');
const card = (await op.$$('fieldset.group')).at(-1);
assert.equal(await card.$eval('legend', (e) => e.textContent), 'Client X');
await (await card.$('[name=work]')).select('me@acme.example');
await op.click('#save');
await op.waitForFunction(() => document.getElementById('status').textContent === 'Saved.');
if (process.env.SHOT) await op.screenshot({ path: process.env.SHOT, fullPage: true });
const saved = (await ev(() => chrome.storage.local.get('config'))).config.agencies.at(-1);
assert.deepEqual(saved, { name: 'Client X', aliases: ['Client X'], sites: [], data: '', work: 'me@acme.example' });
await go(t, 'https://mail.google.com/mail/u/0/#inbox');
console.log('10 settings page, new group "Client X" ->', await settle(t, pinnedTo('me@acme.example'), 'settings page group'));

// 11. Export, then Import that file: the same settings come back. A bad file is refused.
await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: profile });
await op.click('#export');
const exported = path.join(profile, 'account-picker-settings.json');
for (let i = 0; i < 40 && !fs.existsSync(exported); i++) await sleep(150);
const before = (await ev(() => chrome.storage.local.get('config'))).config;
assert.deepEqual(JSON.parse(fs.readFileSync(exported, 'utf8')), before);
await op.$eval('#accounts', (e) => { e.value = ''; });
await (await op.$('#file')).uploadFile(exported);
await op.waitForFunction(() => document.getElementById('status').textContent === 'Imported. Save to keep it.');
assert.equal(await op.$eval('#accounts', (e) => e.value), before.accounts.join('\n'));
fs.writeFileSync(path.join(profile, 'bad.json'), '{"accounts": ["nope"]}');
await (await op.$('#file')).uploadFile(path.join(profile, 'bad.json'));
await op.waitForFunction(() => document.getElementById('status').hasAttribute('data-error'));
console.log('11 export -> import round trip; bad file refused');

await browser.close();
srv.close();
tls.close();
fs.rmSync(profile, { recursive: true, force: true });
console.log('E2E: all scenarios passed');
