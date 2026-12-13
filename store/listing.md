# Chrome Web Store listing

Text to paste into the Developer Dashboard. Not part of the extension.

## Store listing

**Name:** Account Picker (from the manifest)

**Summary:** from the manifest's description.

**Category:** Productivity → Tools

**Description:**

> For people signed in to several Google accounts in one Chrome profile.
>
> Name a tab group after a client, and any Google link you open in it opens as that client's account. If it can't tell which account you mean, a small chooser asks.
>
> • Works with tab groups, bookmark folders and the page you clicked the link on.
> • Two accounts per group if you need them: one for Analytics, Search Console, Tag Manager, Ads and Looker Studio, one for Gmail, Calendar, Drive, Docs and Meet.
> • Pick with keys 1 to 9. Remember saves your pick for that GA property, Search Console site, Ads account or file.
> • The toolbar button reopens the Google page you're on as a different account.
> • Export and Import your settings to move them between Chrome profiles.
>
> It only acts on Google app links. Everything else is left alone.
>
> Private by design: your settings stay in your Chrome profile. Nothing is collected or sent anywhere.
>
> Not affiliated with Google.

**Icon:** `icon128.png` · **Screenshots:** `store/screenshot.png`, `store/screenshot-settings.png` (1280×800)

**Homepage URL:** https://github.com/ihavebenjamin/account-picker · **Support URL:** https://github.com/ihavebenjamin/account-picker/issues

## Privacy practices

**Single purpose:** Open Google links as the right Google account, picked by tab group, bookmark folder or the page the link was clicked on.

**Permission justifications:**

- **webNavigation:** sees when a Google app link starts to load, so it can open it as the right account.
- **tabs:** reads the address and title of the tab a link was opened from, and sends the tab to the address for the chosen account.
- **bookmarks:** looks up which bookmark folder a Google link is saved in.
- **tabGroups:** reads the name of the tab group a tab is in.
- **storage:** keeps your settings in this Chrome profile.

No host permissions.

**Remote code:** No.

**Data usage:** tick **Personally identifiable information** (the account email addresses you type into the settings) and **Web history** (the addresses of Google links and of the page they were opened from). Both stay on the device. Then tick the three certifications.

**Privacy policy URL:** https://github.com/ihavebenjamin/account-picker/blob/main/PRIVACY.md

**Test instructions:** The settings page opens on install. Add two accounts, then add a group named Test and pick an account for Gmail. Put a tab in a tab group named Test and open https://mail.google.com/. It reloads with authuser=(the account you picked) in the address. Open a Search Console link from a tab outside any group to see nothing change. No login is needed to see the redirect.
