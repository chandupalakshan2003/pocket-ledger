# Pocket Ledger

A private money tracker that runs as an installable web app (PWA). No account, no ads, no tracking. All data stays on the phone.

## What's inside
- **Home**: balance, *Left to spend today* (balance minus upcoming bills, spread over the days left), a day-by-day spending strip, what's coming up.
- **Activity**: every entry by day, with search and filters. Tap an entry to edit, duplicate, split a bill or delete.
- **Insights**: spending forecast, pace against last month, cash flow, category changes, calendar heat map, weekday habits, top places, net worth, plain-language highlights. All calculated on the phone.
- **Plan**: budgets, bills and repeats, goals, people (lent / borrowed), wishlist, notes.
- **Settings** (profile picture on Home): security, 5 themes in light/dark, money options, backup and restore, snapshots, export.

## Security model
| Area | What it does |
|---|---|
| Storage | IndexedDB on the device. Nothing is sent anywhere. |
| App lock | PIN (6 digits) or passphrase. Data is **encrypted at rest** with AES-256-GCM; key from PBKDF2-SHA256 (600,000 rounds). Key lives in memory only while unlocked; locking wipes it and the screen. |
| Brute force | Delay after 5 wrong tries. A passphrase is much stronger than a PIN if someone copies the storage files. |
| Old PINs | A 4-digit PIN from v1.x is verified once, then data is upgraded to encrypted storage automatically. |
| Backups | Optional password-protected `.plbackup` files. Restore validates every field and rebuilds data from known fields only. |
| Web security | Strict CSP: scripts, styles and fonts only from the app itself, no inline styles or scripts, no external requests except the optional feedback form. User text is always escaped. CSV export neutralises spreadsheet formulas. |
| Privacy | Hide-amounts toggle, blank app preview in the recent-apps list, auto-lock after leaving (configurable) and after 5 idle minutes. |
| Safety net | Daily snapshots for 5 days (encrypted when lock is on) to recover from mistakes. |

A forgotten PIN/passphrase **cannot be recovered**; the only way back is resetting the app and restoring a backup. This is by design and is explained in the app.

## Project layout
```
index.html          app shell + Content-Security-Policy
css/app.css         design tokens (5 themes x light/dark) and components
js/version.js       APP_VER, POLICY_VER, WHATS_NEW, FEEDBACK_FORM_ID  <- edit this to release
js/core.js          pure logic: periods, balances, safe-to-spend, insights, validation (unit tested)
js/store.js         storage, encryption, lock, snapshots, backups, migration
js/ui.js            sheets, toast, forms, back-button handling
js/views.js         Home, Activity, Insights, Plan, Settings pages
js/entry.js         add/edit entry sheet
js/forms.js         all other sheets and actions
js/gates.js         lock screen, onboarding, policy
js/charts.js        SVG charts and the guilloché rosette
sw.js               offline cache (version comes from js/version.js)
tests/              node --test (logic + theme contrast)
```

## Run and test
```
python3 -m http.server 8000      # then open http://localhost:8000
node --test                      # unit tests, no dependencies
```

## Release checklist
1. Edit `js/version.js` (`APP_VER`, `WHATS_NEW`). Raise `POLICY_VER` only if `privacy.html` changed in a way users must re-accept.
2. If you add or rename a file, add it to the list in `sw.js`.
3. Push to GitHub. Users see a "New version ready" pill.
4. Optional feedback form: create a Formspree form, put its ID in `FEEDBACK_FORM_ID`.

## Play Store
Wrap the hosted PWA as a Trusted Web Activity (PWABuilder.com or Bubblewrap). It needs the HTTPS URL, the manifest and icons in this repo, and `/.well-known/assetlinks.json` from the tool. `docs/screenshots` has phone screenshots for the listing.

## Credits
Fonts: Bricolage Grotesque and Instrument Sans (SIL Open Font License), bundled. Icons: Lucide (ISC), inlined.
