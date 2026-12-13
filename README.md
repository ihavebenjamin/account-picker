![Account Picker: open Google links as the right account for each tab group](store/promo-marquee.png)

A Chrome extension for people signed in to several Google accounts in one Chrome profile. Not affiliated with Google.

Name a tab group after a client, say `Acme`. Any Google link you open in that group opens as your Acme account. If it can't tell which account you mean, it asks.

![The chooser, asking which account to open a Google Analytics link as](store/screenshot.png)

- Works with tab groups, bookmark folders and the page you clicked the link on.
- Gives each group two accounts if you need them: one for data apps (Analytics, Search Console, Tag Manager, Ads, Looker Studio) and one for work apps (Gmail, Calendar, Drive, Docs, Meet).
- The chooser takes keys 1 to 9. **Remember** saves your pick for that GA property, Tag Manager container, Search Console site, Ads account, Looker report or Drive file.
- The toolbar button reopens the Google page you're on as a different account.

## Install

It isn't on the Chrome Web Store yet, so for now you load it by hand:

1. Click **Code → Download ZIP** on this page and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the unzipped folder.
4. The settings page opens. List your Google accounts first, then add a group for each tab group.

## Settings

Open them from the toolbar button, or **Details → Extension options** in `chrome://extensions`.

- **Accounts:** the Google accounts signed in to this Chrome profile, one per line. The first nine get keys 1 to 9 in the chooser. Chrome's sign-in order doesn't matter, because links are opened by email address.
- **Tab groups:** one box per group. Type the tab group or bookmark folder names it covers, then pick an account for data apps and one for work apps. "Ask me" shows the chooser. Tab groups you have open that aren't set up yet show a **+** button.
- **Sites (optional):** links clicked on these sites use the group too, for example `app.asana.com`.
- **Rules:** `fragment => account or group`, one per line. A rule beats everything else. Remembered picks are added here.
- **Export and Import:** save your settings to a file, or load them into another Chrome profile.

## How it decides

It only acts on Google apps: Analytics, Search Console, Tag Manager, Ads, Looker Studio, Business Profile, Merchant Center and Cloud Console (data), and Gmail, Calendar, Drive, Docs, Meet, Chat, Contacts, Keep, Sites, Apps Script and Admin (work). Everything else is left alone.

It checks these in order. The first match wins.

1. **Rules.** A line like `p123456789 => you@example.com` or `sc-domain:client.com => Acme`.
2. **Bookmark folder.** If the link is one of your bookmarks, the nearest group folder above it. If the same link is saved under two groups, you get the chooser.
3. **Tab group.** The group of this tab, or of the tab it was opened from.
4. **The page you clicked from.** A Google tab it already opened, an account email in that tab's title (Gmail shows one), or one of the group's sites.

It stays quiet when:

- the link already says which account, with `authuser=you@example.com`;
- you click a link inside a Google app that stays in the same app or already names an account (`/u/1/` or `authuser=1`), because Google set that up for this profile;
- nothing matches, so the link opens unchanged.

Links from another app, like a mail app, get the chooser if nothing matches. Docs, Sheets and Slides links are the exception, because Google picks an account with access by itself.

## Good to know

- It works by adding `authuser=you@example.com` to the link. Google doesn't document this, so an app could ignore it one day.
- For Google Ads links it also removes `__u` and `euid`, the user ids of whoever copied the link, so they can't override the account.
- Bookmark matching needs the exact address.
- After it redirects a tab, it ignores that Google app in the same tab for 4 seconds, so it doesn't fight Google's own redirects.
- A link from another app starts loading as Google's default account before the chooser replaces it. Chrome only says where a link came from once the page loads.
- Only tested on a Mac.

Settings stay in your Chrome profile. Nothing is collected or sent anywhere. See [PRIVACY.md](PRIVACY.md).

## Develop

- `node test.mjs` checks the link rewriting and matching.
- `node e2e.mjs` loads the extension in Chrome for Testing and runs the real cases with made-up accounts from `sample-config.mjs`. DNS is blocked and Google is stubbed, so nothing leaves your computer. It needs `puppeteer-core`: set `PUPPETEER_DIR` to its `node_modules` folder and `CHROME` to Chrome for Testing.
- Store ZIP: `mkdir -p dist && zip -j dist/account-picker.zip manifest.json *.js *.html *.png`

MIT license.
