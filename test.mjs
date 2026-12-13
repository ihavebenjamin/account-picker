// Self-check for lib.js: `node test.mjs` (Node 22+). Not loaded by Chrome.
import assert from 'node:assert/strict';
import { DEFAULTS, category, pin, pinnedEmail, hasAccountIndex, propertyKey, matchRule,
  agencyByTitle, agencyBySite, validateConfig } from './lib.js';
import { SAMPLE as D } from './sample-config.mjs';

const E = 'me@acme.example';
// pin(): /u/N dropped, authuser=<email>, hash kept
assert.equal(pin('https://mail.google.com/mail/u/0/#inbox', E), 'https://mail.google.com/mail/?authuser=me%40acme.example#inbox');
assert.equal(pin('https://calendar.google.com/calendar/u/2/r', E), 'https://calendar.google.com/calendar/r?authuser=me%40acme.example');
assert.equal(pin('https://docs.google.com/document/u/1/d/abc/edit', E), 'https://docs.google.com/document/d/abc/edit?authuser=me%40acme.example');
assert.equal(pin('https://analytics.google.com/analytics/web/?authuser=1#/p123456789/reports', E),
  'https://analytics.google.com/analytics/web/?authuser=me%40acme.example#/p123456789/reports');
assert.equal(pin('https://search.google.com/u/1/search-console?resource_id=sc-domain%3Ax.com', E),
  'https://search.google.com/search-console?resource_id=sc-domain%3Ax.com&authuser=me%40acme.example');
assert.equal(pin('https://ads.google.com/aw/overview?ocid=11&euid=22&__u=33&__c=44&authuser=0', E),
  'https://ads.google.com/aw/overview?ocid=11&__c=44&authuser=me%40acme.example');
assert.equal(pinnedEmail(pin('https://mail.google.com/mail/u/0/', E)), E);
assert.equal(pinnedEmail('https://mail.google.com/mail/?authuser=2'), '');

// category()
assert.equal(category('https://analytics.google.com/analytics/web/'), 'data');
assert.equal(category('https://search.google.com/search-console/performance'), 'data');
assert.equal(category('https://mail.google.com/mail/u/0/'), 'work');
assert.equal(category('https://www.google.com/search?q=x'), null);
assert.equal(category('https://accounts.google.com/ServiceLogin'), null);
assert.equal(category('https://search.google.com/test/rich-results'), null);

// hasAccountIndex()
assert.ok(hasAccountIndex('https://mail.google.com/mail/u/3/#inbox'));
assert.ok(hasAccountIndex('https://tagmanager.google.com/?authuser=1#/home'));
assert.ok(!hasAccountIndex('https://docs.google.com/document/d/abc/edit'));

// propertyKey()
const k = (u) => propertyKey(u).key;
assert.equal(k('https://analytics.google.com/analytics/web/?authuser=1#/p123456789/reports/intelligenthome'), 'p123456789');
assert.equal(k('https://tagmanager.google.com/#/container/accounts/6000/containers/7777/workspaces/3'), 'containers/7777');
assert.equal(k('https://search.google.com/search-console?resource_id=sc-domain%3Aclient.com'), 'sc-domain:client.com');
assert.equal(k('https://ads.google.com/aw/overview?ocid=11&__c=44'), 'ocid=11');
assert.equal(k('https://lookerstudio.google.com/u/0/reporting/1a2b-3c/page/x'), 'reporting/1a2b-3c');
assert.equal(k('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWx/edit'), '1AbCdEfGhIjKlMnOpQrStUvWx');
assert.deepEqual(propertyKey('https://mail.google.com/mail/u/0/'), { key: 'mail.google.com', specific: false });

// matchRule(): whole-token, first match wins, comments ignored, decoded URL
const rules = '# p1 => nobody@x.com\np12345678 => short@x.com\np123456789 => long@x.com\nsc-domain:client.com => Acme\n';
assert.equal(matchRule('https://analytics.google.com/analytics/web/#/p123456789/reports', rules), 'long@x.com');
assert.equal(matchRule('https://search.google.com/search-console?resource_id=sc-domain%3Aclient.com', rules), 'Acme');
assert.equal(matchRule('https://search.google.com/search-console?resource_id=sc-domain%3Aclient.community', rules), '');
assert.equal(matchRule('https://analytics.google.com/analytics/web/#/p1/x', rules), '');

// agency lookups
assert.equal(agencyByTitle(D, 'Acme')?.name, 'Acme');
assert.equal(agencyByTitle(D, 'NW')?.name, 'Northwind');
assert.equal(agencyByTitle(D, 'Globex Corp')?.name, 'Globex');
assert.equal(agencyByTitle(D, 'Members'), undefined); // "me" inside a word must not match Personal
assert.equal(agencyByTitle(D, 'Daily'), undefined);
assert.equal(agencyByTitle(D, 'Side Project Ideas')?.name, 'Personal');
assert.equal(agencyBySite(D, 'https://www.wrike.com/workspace.htm')?.name, 'Globex');
assert.equal(agencyBySite(D, 'https://notwrike.com/'), undefined);

// validateConfig(); the shipped defaults set up no accounts
validateConfig(D);
validateConfig(DEFAULTS);
assert.deepEqual([DEFAULTS.accounts, DEFAULTS.agencies], [[], []]);
assert.throws(() => validateConfig({ ...D, accounts: ['nope'] }));
assert.throws(() => validateConfig({ ...D, agencies: [{ name: 'X', aliases: [], sites: [], data: 'bad' }] }));

console.log('lib.js: all checks passed');
