# Spool Stock setup

Do these in order to run your own copy. Nothing here costs money. The phone uses the website. The Windows exe carries its own copy of the app, built on your PC, and so can an optional Android app.

## 0. GitHub (the website)

1. Create a repository, or fork this one. Make it **Public**, as free GitHub Pages needs that.
2. Open **Settings > Pages** and set **Source** to **GitHub Actions**.
3. Open **Settings > Secrets and variables > Actions**, press **New repository secret**, call it `FIREBASE_API_KEY` and paste in the Firebase `apiKey` (from step 1). It's added to `config.js` each time the site publishes.

Pushing to `main` publishes the site. Publishing the code is safe: your data, password and logos are not in it.

## 1. Firebase

1. Go to https://console.firebase.google.com and create a project. You can turn Google Analytics off.
2. Open **Firestore Database** and press **Create database**. Choose a location near you and **production mode**.
3. Open the **Rules** tab, replace everything with the contents of `firestore.rules`, and press **Publish**.
4. Open **Authentication**, press **Get started**, open **Sign-in method**, then enable **Email/Password**.
5. Open **Project settings** (the gear), scroll to **Your apps**, press the web icon `</>`, name it and register it. Don't tick Firebase Hosting.
6. Copy the `firebaseConfig` object.

## 2. Your settings

Fill in `site/config.js`:

| Setting | What goes in it |
|---|---|
| `siteUrl` | Your website's address. Sticker QR codes hold it, so set it before printing. |
| `readerUrl` | Your copy of Spool Reader, or leave it out. |
| `firebase` | The object you copied, leaving `apiKey` as `__FIREBASE_API_KEY__`. |

Put the `apiKey` value in `private\firebase-api-key.txt` too. The app builds add it to their copy, and `private\` is git-ignored, so it's never committed.

## 3. Build the apps

You need Node.js and Git. Then, from the project folder, `npm install` once.

**Windows**

1. Run `npm run exe`. The first run downloads Electron and the catalogue sources, so it takes a few minutes.
2. Run `dist\Spool Stock.exe`. It isn't code signed, so if SmartScreen appears, choose **More info > Run anyway**.

**Android** (optional, for an Android phone)

1. Install Java and the Android SDK once (see [Android build tools](#android-build-tools) below).
2. Run `npm run apk`.
3. Copy `dist\Spool Stock.apk` to your phone (a USB cable, or Google Drive), open it, and allow installing from that app when asked. Allow the camera the first time you scan.

After changing the app, run both again to update them (close the exe first). Add ` -- --quick` to skip refreshing the catalogue. A new APK installs over the old one as long as `private\android\debug.keystore` stays the same, so keep that file.

## 4. First sign in

1. Open the website or the exe, enter your email and a password, then press **Create account**.
2. Back in Firebase, go to **Authentication > Settings > User actions** and untick **Enable create (sign-up)**, so nobody else can make an account.

Keep the password in a password manager. You'll use it once on each device.

On an iPhone, open the website in Safari and use **Share > Add to Home Screen**, so it opens like an app and works with no signal.

## 5. Set up your storage

Accounts start with no storages, so add what you own under **Setup > Add storage**.

1. Choose what it is. The type sets the defaults, such as 4 numbered spaces for a multi-material unit.
2. Name it and change anything that doesn't match yours.
3. Use **Group** to keep things together, such as a printer and what feeds it.
4. Use **How many like this** if you have several of the same.

Each storage gets one sticker, which goes in the queue on the Stickers page. To start again, use **Remove all storages** in Setup. Your spools stay in stock.

## Orca plugin (Bambu printers)

1. Under **Setup > Printers**, add each printer with its serial number and what feeds it.
2. Under **Setup > Orca plugin**, press **Download the plugin**, and follow [its steps](orca-plugin/spoolstock/README.md) to install it in OrcaSlicer 2.5 and sign it in.

The printers need LAN mode on. Their IPs and access codes stay in the plugin on your PC.

## Using Spool Reader

Spool Reader is the separate Claude artifact for photos. Publish `reader/spool-reader.html` as an artifact to get your own copy.

1. **Read labels:** add photos, read them, check the results under To export.
2. **Download file** or **Copy** there, then in Spool Stock use **Add > Import from Spool Reader**.
3. **Identify:** in Spool Stock use **Setup > Copy stock list**, then load it in Spool Reader's Identify tab.

## Logos

Each logo only has to be found once. It's saved to your account, so every device and every future sticker pulls it from there.

- **Common brands** with a Simple Icons vector come through automatically.
- **Other brands:** open **Setup**, press **Find logo** and pick one if Wikimedia has it.
- **If nothing's found:** upload an SVG or PNG once, or crop it from a label photo in Spool Reader.

Every logo is turned solid black on transparent. No API keys are needed.

## Printing stickers

Print from the Windows app or a browser, at 100% or Actual size. Do a test on plain paper first using the outlines option.

Stickers hold the website's address plus the code, such as `#s0012`, so the phone's own camera opens them. The apps' scanners read the code whatever the address.

Spools are slippery plastic and go in warm dryers, so paper labels peel. Polyester labels with a strong permanent glue hold, such as Avery L7063-20 (99.1 x 38.1 mm, 14 per sheet, laser printers only). Wipe the spool with isopropyl alcohol first, press the label down firmly on a flat part of the side, and leave it a day before it goes in a dryer.

## Android build tools

Only needed for `npm run apk`. In PowerShell:

```powershell
winget install Microsoft.OpenJDK.17
```

Then the Android SDK's command-line tools, without Android Studio:

1. Download **Command line tools only** for Windows from https://developer.android.com/studio#command-line-tools-only.
2. Unzip it so that `%LOCALAPPDATA%\Android\Sdk\cmdline-tools\latest\bin\sdkmanager.bat` exists (the zip has a `cmdline-tools` folder: rename it to `latest` inside a new `cmdline-tools` folder).
3. In a new PowerShell window:

```powershell
$sdk = "$env:LOCALAPPDATA\Android\Sdk\cmdline-tools\latest\bin\sdkmanager.bat"
& $sdk --licenses
& $sdk "platform-tools" "platforms;android-34" "build-tools;34.0.0"
```

`npm run apk` finds Java and the SDK in those places, or in `JAVA_HOME` and `ANDROID_HOME` if you set them.

## Running the tests on Windows

Only needed if you're changing the code. In PowerShell, from the project folder:

```powershell
winget install OpenJS.NodeJS.LTS Gyan.FFmpeg ShiningLight.OpenSSL.Light oschwartz10612.Poppler
```

Close PowerShell and open a new window so it picks up the new tools, then:

```powershell
pip install ruff
npm install
npm install --no-save playwright
npx playwright install chromium
npm test
```

If a suite says it needs a tool that you've just installed, open another new window. The reader suite uses a file the app suite writes, so it only passes once the app suite does.

The OpenSSL installer doesn't add itself to the PATH, so the plugin and probe suites also look in `C:\Program Files\OpenSSL-Win64\bin`. The sticker sheet check reads QR codes with the app's own jsQR rather than OpenCV, as Windows Smart App Control blocks OpenCV's unsigned files.
