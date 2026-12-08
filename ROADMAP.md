# Spool Stock roadmap

A filament inventory built around QR stickers: a website (the phone uses it), a Windows exe that carries its own copy of the app, and an optional Android app that does too, plus a separate Claude artifact for photo work.

## Files

- `site/`: the app. `index.html` holds nearly everything. `config.js` holds the website's address (`siteUrl`, which sticker QR codes hold) and the Firebase details. The API key is added from the `FIREBASE_API_KEY` repository secret when the site publishes, and from `private/firebase-api-key.txt` when the apps are built.
- `site/catalogue.json`: the filament catalogue, built by `tools/build-catalogue.mjs` from SpoolmanDB.
- `tools/catalogue-extra.json`: additions and corrections checked against manufacturers' own sites, applied every time the catalogue is built.
- `reader/spool-reader.html`: copy of the Spool Reader artifact.
- `wrappers/android/`: the Android app (Capacitor). `build.mjs` (`npm run apk`) makes its own copy of the app in `www/` (git-ignored), adds the camera, `spoolstock://` links and the home screen shortcuts to the Android project, and builds `dist\Spool Stock.apk`.
- `wrappers/windows/`: the Windows exe (Electron). `build.mjs` (`npm run exe`) makes its own copy of the app in `app/` (git-ignored) and packs `dist\Spool Stock.exe`. `serve.js` serves that copy to its window, `links.js` reads `spoolstock://` links, `preload.js` and `orca.js` are the Orca bridge.
- `tools/bundle.mjs`: makes the app copy both apps carry: the site, the Firebase key, a freshly built catalogue, the fonts and (for the exe) the Orca plugin.
- `firestore.rules`: keeps each account to its own data.
- `tools/format.mjs` and `tools/test-all.mjs`: `npm run format` and `npm test`. `package.json` only holds these developer tools; the app has no build step.
- `test/`: `run.js` for the app, `reader.js` for Spool Reader, `orca.js` for the Windows Orca bridge, `exe.js` for the exe's file server, `plugin.py` and `probe.py` for the Orca plugins (`plugin.py` also runs `plugin-tab.js`, which checks the tab's Stock and Presets views in Chromium). They use stand-ins for Firebase, Claude, Orca and the printers.
- `orca-plugin/spoolstock/`: the OrcaSlicer 2.5 plugin that takes each print off the spools it used.
- `orca-plugin/probe/`: the read-only test plugin used to find out what Orca and the printers report. Its README has what it found.
- `SETUP.md`: first time setup.
- `.github/workflows/`: `site.yml` adds the Firebase key from the `FIREBASE_API_KEY` secret, refreshes the catalogue and publishes the site. `apps.yml` builds an Android APK that opens the website (the older kind; `npm run apk` makes one with its own copy).
- `CLAUDE.md`: house rules, tests, building and agreed next steps, read automatically by Claude Code. Kept locally and git-ignored.

## How it fits together

- The website is `site/` as it is, published by `site.yml`, with `sw.js` keeping it working offline. The Windows exe and the Android app each carry a copy of `site/` made by `tools/bundle.mjs`, without `sw.js`: the Firebase key from `private/firebase-api-key.txt` (or `FIREBASE_API_KEY`), the catalogue rebuilt from the same three sources (cloned into `dist/catalogue-sources`, falling back to the committed copy, or skipped with `--quick`), the Google fonts in `fonts/`, and the build time and commit in `config.js` (`SPOOL_CONFIG.build`). The apps only reach Firebase over the internet. Rebuild the exe after every change to `site/`.
- The exe serves its copy on `http://127.0.0.1:7342` (the next free port if that one's taken; sign-in and saved data are kept per address), along with `spool_stock.py` for the plugin's updates. Links to anywhere else open in the browser. The page sees `window.spoolStockDesktop` (`IS_DESKTOP`) and shows the build at the foot of Setup. The exe registers itself for `spoolstock://` links (the portable exe's own path, from `PORTABLE_EXECUTABLE_FILE`), and `spoolstock://s0012` opens `#s0012`, starting the exe if it's closed.
- The Android app serves its copy inside itself (`https://localhost`), with `SpoolStockApp` in its user agent (`IS_APP`). It opens `spoolstock://` links through Capacitor's App plugin (`watchAppLinks`, `linkHash`), so a sticker read with the phone's own camera opens in it. Its home screen shortcuts are `spoolstock://scan`, `add`, `log` and `usage`. It's signed with the debug key in `private/android/debug.keystore`, so keep that: a new key means uninstalling the old app first.
- Data lives in Firestore under `users/<uid>/`: `spools`, `locations`, `brands`, `profiles`, `printers`, `jobs`, `config/main`.
- Writes land in the phone's local copy first and sync when there's signal, so the app never waits on them.
- Sticker QR codes hold the website's address plus `#s0012` for a spool or `#loc-top-shelf` for a storage, so the phone's own camera opens them. `parseCode` reads the code at the end whatever the address, and also reads `spoolstock://s0012`, the link the exe and the Android app open.
- The Scan page runs a live camera: scan a spool, then a storage. A phone's normal camera also works through the link.
- A storage is one record with one sticker. `kind` picks the defaults from `STORE_TYPES`. `spaces` and `capacity` say whether spools sit in numbered spaces or loose, `group` keeps storages together, and `warn` lists materials to flag.
- Every spool is a 1 kg spool: `netG` is always 1000, and what's on it is `remainG`. Adding or editing a spool asks for the filament left, out of 1000 g, and imports from Spool Reader take its weight as what's left. Any spool saved with another full weight is set to 1000 g whenever the app loads, keeping what was on it (`kiloSpools`).
- A spool in a storage with spaces also has a `slot`. In a loose storage it has a `pos`, which sets its order, and a moved-in spool goes to the end. Older accounts with one record per slot are folded into one storage once, on first load.
- Spool Reader keeps its own list and hands spools over as a `spool-stock-import` JSON file. Spool Stock hands its stock back as a `spool-stock-list` file.
- Print settings come from your own saved settings first, then the catalogue, then a typical table per material. Drying starts from that table, as the catalogue has none, unless `catalogue-extra.json` gives a value. Your edits are remembered per filament.
- The catalogue lists manufacturers and their product names. It's fetched once and kept for offline use. Saved names join the list for that manufacturer. A filament's other names (`a`, one or a list) are searchable too. Searches treat HS as high speed, HF as high flow, CF as carbon fibre and GF as glass fibre.
- Catalogue lines that OrcaSlicer's filament library has a profile for carry its name (`o`), read from inside each profile file, as a few file names differ from the preset (`Bambu Support For PLA-PETG @System.json` holds `Bambu Support For PLA/PETG @System`; the printer versions are corrected the same way), and the library's generic profiles are listed in `orca.generic`. Owned filaments with an Orca profile use it as it is. The rest get a user preset that inherits a generic profile, with the app's temperatures. The Windows app's `preload.js` and `orca.js` let the site write those presets into `%APPDATA%\OrcaSlicer\user\<folder>\filament`, and set the `filaments` section of `OrcaSlicer.conf` to the exact Orca preset names the catalogue lists for your filaments (`orca.variants`, read from Orca's source, Bambu printer versions included, as newer Orca packs its profiles into one file per brand) (with a fresh MD5 checksum line) to every installed variant of your filaments, after backing it up to `OrcaSlicer.conf.spoolstock.bak`. It refuses while `orca-slicer.exe` is running, accepts only filament user presets, and only from the Spool Stock site.
- Printers live in `printers`: `{name, serial, feeds: [{kind: "ams", unit: 1, loc}, {kind: "external", loc, space}]}`. `SpoolStock.trayToSpool(printer, unit, tray)` turns the printer's own numbering (AMS unit and tray from 0, or "external") into the spool in that space. Printer IPs and access codes never go to Firebase.
- The app keeps `config/orca` up to date for the plugin: `{v, sig, at, items}`, one item per owned filament with `name`, `label`, `own`, `parents` (Orca profiles it can build on, in order) and `text` (the preset JSON, as the download zip has it). It's rewritten whenever its signature changes, once the catalogue and the live data have loaded.
- The plugin's Presets view writes those as a local preset bundle, `user/<folder>/_local/spool-stock/` with `bundle_metadata.json` and `filament/<name>.json`, which Orca shows as its own group. The folder comes from a user preset's file path, then `preset_folder` in `OrcaSlicer.conf`. Each preset inherits the first of its `parents` Orca has (`find_preset`), keeps only plain setting keys (nothing that limits printers or reaches one), and then `orca.host.preset.bundles.reload_local("spool-stock")` makes it live. Without that call Orca needs a restart. Same-named presets from the Windows app in `user/<folder>/filament` are moved to `spoolstock/old-presets`. State is in `spoolstock/presets.json`, and each run logs `presets.sync`.
- The plugin's Cameras view relays RTSP cameras without decoding: an RTSP client over TCP (Digest or Basic sign-in, `interleaved=0-1`, a `GET_PARAMETER` every 25 s), H.264 taken out of the RTP packets (single, STAP-A and FU-A), and each frame rewrapped as a fragmented MP4 `moof`/`mdat` after a `ftyp`/`moov` header built from the SPS and PPS. The tab asks for new fragments every 300 ms and plays them with MediaSource. A camera starts when asked for and stops 10 s after the asking stops. Fragments are kept from the last two keyframes, so a page that opens late starts on a keyframe. Links live in `spoolstock/cameras.json`, and passwords are redacted from the log.
- Every print taken off a spool is a document in `jobs`: `{at, printer, job, plate, pct, source, items: [{spool, g}], undone}`. The plugin writes `source: "orca"` with the id `<serial>-<ms>`, and Log a print writes `source: "manual"` with the id `m-<ms>`. Each spool also keeps its own `prints` lines. The Usage page (`allPrints`, `usageBins`, `vUsage`) works from jobs, plus older spool-only lines from before hand-logged prints were jobs.
- The full backup is `{format: "spool-stock-backup", version: 2, saved, spools, locations, brands, profiles, printers, jobs, config}`. `readBackup` checks a file and `runRestore(replace)` writes it back.
- Per device choices live in localStorage: `theme`, `stockSort`, `usageRange`, `setupOpen`, `scanTarget`.
- The plugin updates itself from the Windows app: `check_update` fetches `spool_stock.py` from `APP_URL` (`http://127.0.0.1:7342/`, or the sign-in code's `s` when it was made in the exe on another port) every 6 hours while the exe is open, and `install_update` replaces its own file only when asked, after checking it's this plugin, newer and valid Python. A spool card in its Stock view opens `spoolstock://s0012`.
- The Orca plugin (`spool_stock.py`, one Python file) keeps a status connection to each printer (MQTT on 8883, user `bblp` and the access code, subscribed to that printer's own topic, serial read from its certificate). The printer's `project_file` message gives `ams_mapping2` (`{ams_id, slot_id}` per filament, `ams_id` 255 for the external spool). As soon as the job is sent (and again once printing is under way, if that fails) it reads the job's `.3mf` from the printer over implicit FTPS on 990 and takes `used_g` per filament from `slice_info.config`. The same trays-to-spool rules as `trayToSpool` find the spools. A finished print is written in one Firestore commit: each spool's `remainG` and `prints`, checked against the spool's last update, plus `jobs/<serial>-<ms>`, which must not exist yet, so nothing is taken off twice. A failed (`gcode_state` FAILED) or cancelled (`print_error` 50348044) print waits in the tab with the printer's `mc_percent`. The app's Undo puts the grams back and removes the matching print entry.
- Orca only asks permission for connections started on its main thread, so the plugin starts one to each printer, camera and Google host from the tab. It never waits for an answer (a non-blocking connect), because Orca checks as a connection starts, and a switched off printer would otherwise freeze Orca. The real connections run on background threads, connecting in 0.25 s slices that check for a stop, so closing Orca is never held up. A printer that doesn't answer is retried every 3 s, doubling to once a minute, with one log line per kind of failure. A connected printer that sends nothing for 90 s is treated as gone.
- The plugin signs in with a code from Setup: `SS1.` and base64 JSON of the web API key, project, user ID and the browser's refresh token. It swaps that for ID tokens and uses Firestore's REST interface. Orca's audit permissions only prompt on its main thread, so the printers and Google's hosts are reached once from the tab first. If background calls are still refused, the tab's two-second poll does the sending. Its state (`jobs.json`) survives a restart of Orca mid-print.
- The catalogue is rebuilt from SpoolmanDB, the Open Filament Database and OrcaSlicer's filament library by `site.yml` on every publish and once a week, and each time an app is built. If that fails, the committed copy is used.
- The Open Filament Database (MIT) is merged in for every brand. Where a filament matches by name, its manufacturer ranges, drying, spool weight and colours fill in what SpoolmanDB has. Filaments and manufacturers SpoolmanDB lacks are added. Names are matched on their words, so CF and carbon fiber, or a missing "(NFC)", still match. That gives about 195 manufacturers and 2,200 filaments. `catalogue-extra.json` is applied last, so hand checked values win.
- Logos are found once and stored per manufacturer in your account: Simple Icons for exact vector matches, Wikimedia Commons as choices, or your own upload. All are turned solid black on transparent. No API keys.
- Spool rings are sized like a real 1 kg roll: the filament left is the area between the core and the outside, so a ring shrinks slowly at first and quickly near the core. Anything over 1 kg draws as full.
- Stickers are black except for the colour box: solid, triangles for split colours, or a left to right blend for gradients.
- Wide labels use `wideSpoolOps` and `wideLocOps`. Density comes from the catalogue line, the empty spool weight from the spool, then its brand, then the catalogue. The PDF's built-in font has no ³, so it's drawn as a small raised 3. `test/sheet_check.js` checks a printed sheet: each QR code scans inside its own label, nothing lands in the gaps, and where the codes sit and how big they are. It reads the codes with the app's own jsQR in overlapping windows, since jsQR finds one code at a time and gets confused by codes that touch.
- The Firebase key isn't in the repo or its history. It's kept in the `FIREBASE_API_KEY` secret for the website and in `private/firebase-api-key.txt` for the app builds, and the apps' copies (`wrappers/windows/app/`, `wrappers/android/www/`) are git-ignored. The key is restricted to Firebase services, sign-ups are off, and `firestore.rules` protects the data.

## Done

- [x] Stock view with each storage drawn with its spools, rings showing colour and weight left
- [x] Add by hand, or import from Spool Reader
- [x] Sticker PDF for A4 sheets, remembering the next free sticker
- [x] Storage stickers
- [x] Live camera scanning, plus photo and typed code as fallbacks
- [x] Storage built from scratch, with types, groups, spaces, limits and material warnings
- [x] One storage with numbered spaces, swapping when full, and moving between spaces
- [x] Reorder storages
- [x] Owned filaments in Orca: Orca's own profile where one matches, a generic-based preset with your temperatures where not, and Orca's filament list set to just your filaments from the Windows app, with backup and restore
- [x] Orca plugin: finished prints taken off the spools in the trays they used, failed and cancelled ones confirmed in Orca's tab with how far they got, and Undo in the app
- [x] Orca plugin warns as a job starts if a spool it uses has less left than the print needs, and follows Orca's light or dark mode
- [x] Stock view in the Orca plugin's tab: spool cards with colour, weight bar and storage, with search, low only, and grouping by storage, material or brand
- [x] Live preset sync: the plugin keeps a Spool Stock group in Orca's filament list from the app's list of owned filaments, reloaded while Orca is open
- [x] Cameras in the Orca plugin's tab: Tapo and other RTSP cameras, relayed by the plugin itself, each linked to a printer
- [x] Code tidy-up (Nov 2026): everything formatted (`npm run format`), one test command (`npm test`), named state, section headings and comments throughout
- [x] Usage page: filament used per day, week or month, by material and printer, running low, and every print with Undo. Hand-logged prints are kept as jobs too
- [x] Restore from a JSON backup: add what's missing, or replace everything. Backups now include printers and prints
- [x] Running low list, with Copy list (no buying links)
- [x] Stock list sorting, grams on low spools, two columns on wide screens, notes on spools, / to search
- [x] Setup's sections fold and remember which are open. Theme choice per device
- [x] Home screen shortcuts (Scan, Add, Log a print, Usage), in the web manifest and as Android app shortcuts
- [x] Orca plugin 1.4.0: updates itself from the tab, and opens a spool in the app from its Stock view
- [x] Wide stickers (99.1 x 38.1 mm, 14 per sheet, or any label at least 2.2 times as wide as it's tall): the QR code the full height of the label on the far right, the spool code top right of the text, the finish beside the colour, and diameter, density and empty spool weight beside the print settings. Smaller labels keep their layout.
- [x] Cameras fill the tab (1.3.2): the tiles pick the column count that gives the biggest picture without scrolling, and Add a camera folds away
- [x] Every spool is 1 kg: the form asks for filament left out of 1000 g, and existing spools with another full weight were set to 1000 g
- [x] Printers switched off overnight no longer freeze Orca (1.3.1): the permission check never waits, and the plugin keeps trying in the background and reconnects by itself
- [x] Log a print from an Orca or Bambu Studio sliced file (.gcode.3mf) or G-code, matching filaments to spools, with a percentage for failed prints, a print list per spool and Undo
- [x] Printers in the app, with what feeds each one (AMS units and the external spool mapped to storages and spaces)
- [x] Arrange the spools inside a storage: spaces for a unit or dryer, a set order for shelves and boxes
- [x] Add several storages at once, and remove all of them to start again
- [x] Undo, and a warning when a spool wants hotter than a dryer gives
- [x] Works with no signal
- [x] CSV and JSON download
- [x] Spool Reader: batch label reading, logo cropping, identify against stock
- [x] Automatic logo lookup
- [x] Black stickers with split and gradient colour boxes
- [x] Firebase key moved to a repository secret and cleared from the history
- [x] Square camera viewfinder that frames the QR code
- [x] Search manufacturers, then their own filament names, filling settings, spool weight and colours
- [x] The jw_ maker's mark at the foot of Setup (dark tile, tag-yellow cursor)
- [x] The tests run on Windows too: paths with spaces, `python` instead of `python3`, ruff through Python, CRLF line endings, and a clear message when ffmpeg, OpenSSL or Poppler is missing (setup in SETUP.md)
- [x] First real Windows run (20 Nov 2026), all six suites passing: the sticker sheet check moved from OpenCV (blocked by Smart App Control) to jsQR, the Python suites find OpenSSL in its install folder, and two timing waits allow for Windows taking 2 s to refuse a local connection and longer to start ffmpeg
- [x] Standalone Windows exe (7 Dec 2026): it carries its own copy of the app, fonts and catalogue, built on the PC with `npm run exe`
- [x] Android app that carries its own copy (`npm run apk`, 8 Dec 2026), `spoolstock://` links that the exe and the Android app open, and plugin 1.5.0, which updates from the exe and opens spools in it. The website stays, as the phone is an iPhone, and stickers keep holding its address
- [x] Kept low-key on GitHub (20 Nov 2026): no top-level README or its screenshots, CLAUDE.md kept locally only, and no personal names or setup in the docs or tests (test printers are Alpha and Bravo). The history was rewritten to match.

## Check on first use

- [ ] Decide where the website lives: GitHub Pages as now, or Firebase Hosting so the GitHub repo can be private
- [ ] The Android app on an Android phone, if one is ever used: sign in, camera scanning, stickers read with the phone's own camera, the home screen shortcuts
- [ ] Standalone exe on the PC: sign in, scan with the webcam, save a sticker PDF, Copy list, Send to Orca, and the build date at the foot of Setup
- [ ] Older account's slots folded into one storage on the real data
- [x] Run the Orca probe plugin through a print on each printer, and send the log
- [x] Probe 0.3.1 through a print on each printer: tray mapping, job file and grams all confirmed
- [ ] Orca plugin on the real printers: a finished print on each, and a cancelled one
- [ ] Orca's warning notification and dark mode in the plugin tab, on the real Orca
- [x] Plugin 1.2.0 on the real Orca: **Add them to Orca** loaded the Spool Stock group live, with 22 filaments, and moved 12 Windows app copies aside
- [ ] Bambu Lab Support for PLA/PETG in the Spool Stock group, after the catalogue fix
- [ ] Stock view on the real Orca
- [ ] Plugin 1.5.0 on the real Orca: updating from the exe when the next version is built (`update.installed` or `update.failed` in the log), and clicking a spool opening it in the exe
- [ ] Plugin 1.3.1: open Orca with both printers off (no freeze, tab says they may be switched off), then switch them on (they connect without pressing Connect)
- [x] Plugin Cameras with Tapo cameras on a real Orca (confirmed 20 Nov 2026)
- [ ] Log a print with a real Orca export from each printer
- [ ] Import the Orca presets zip into Orca, and Send to Orca from the rebuilt Windows app, including the filament list
- [ ] Camera inside the APK
- [ ] Sticker alignment on a test sheet printed at Actual size. A 99.1 x 38.1 mm sheet printed with Fit to page (Nov 2026) came out at 96.5%, centred on the printable area (about 4.2 mm in from each edge), so the top row was 4 mm low and the bottom 4 mm high. The labels themselves match the layout: 2.5 mm between columns, none between rows. PDFs now ask the print dialog for actual size (`PrintScaling /None`).
- [ ] Stickers scanning once stuck to a spool
- [ ] Real label photos in Spool Reader
- [ ] Logo lookup against the real services
- [ ] Colour box on real printed stickers

## Next

- [ ] Add drying settings per filament, and fill catalogue gaps by sending additions to SpoolmanDB
- [ ] Save PDFs from the Android app
- [ ] Open sticker links straight in the app instead of the browser

## Ideas

- [ ] Names for spaces in a storage, such as Left and Right
- [ ] Firebase App Check to cut down junk requests
- [ ] Show prints waiting in Orca's tab in the app too
- [ ] Thermal label printer output
- [ ] NFC tags as a one tap alternative to QR
