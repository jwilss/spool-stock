// Builds the Android app: an APK with its own copy of the app, so it never needs a website.
//
//   npm run apk              everything, then dist\Spool Stock.apk
//   npm run apk -- --quick   skip refreshing the catalogue and use the committed copy
//
// Needs Java 17 or newer and the Android SDK (SETUP.md has the commands). The steps:
//   1. tools/bundle.mjs makes the app copy in wrappers\android\www (git-ignored, as it has the Firebase key in it).
//   2. Capacitor makes the Android project in wrappers\android\android the first time (git-ignored too), and this
//      script adds to it: the camera, opening spoolstock:// links (stickers read with the phone's own camera),
//      and the home screen shortcuts (Scan, Add, Log a print, Usage), which are spoolstock:// links as well.
//   3. Icons from assets\icon.png, then Capacitor copies the app in and Gradle builds the APK.
//   4. The APK is signed with a key kept in private\android, so each new APK installs over the last one.
import {copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from "node:fs";
import os from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {makeBundle, dist, root, run, step, fail} from "../../tools/bundle.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const project = path.join(here, "android");

/** The first folder that exists, looking in each place in turn (a * matches the newest version folder). */
function find(...places) {
  for (const place of places.filter(Boolean)) {
    if (!place.includes("*")) {
      if (existsSync(place)) return place;
      continue;
    }
    const parent = path.dirname(place),
      start = path.basename(place).replace("*", "");
    if (!existsSync(parent)) continue;
    const match = readdirSync(parent)
      .filter(n => n.startsWith(start))
      .sort()
      .pop();
    if (match) return path.join(parent, match);
  }
  return "";
}
const javaHome = find(
  process.env.JAVA_HOME,
  "C:/Program Files/Microsoft/jdk-21*",
  "C:/Program Files/Microsoft/jdk-17*",
  "C:/Program Files/Eclipse Adoptium/jdk-21*",
  "C:/Program Files/Eclipse Adoptium/jdk-17*",
  "C:/Program Files/Android/Android Studio/jbr",
);
const sdk = find(
  process.env.ANDROID_HOME,
  process.env.ANDROID_SDK_ROOT,
  path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData/Local"), "Android/Sdk"),
);
if (!javaHome) fail("Java 17 or newer isn't installed. SETUP.md has the command.");
if (!sdk) fail("the Android SDK isn't installed. SETUP.md has the commands.");
const env = {
  ...process.env,
  JAVA_HOME: javaHome,
  ANDROID_HOME: sdk,
  // Gradle signs debug builds with ANDROID_USER_HOME\debug.keystore, made the first time if it's missing.
  // Keeping it in private\ means it's backed up with the project, and every APK can update the last one.
  ANDROID_USER_HOME: path.join(root, "private", "android"),
  PATH: path.join(javaHome, "bin") + path.delimiter + process.env.PATH,
};
mkdirSync(env.ANDROID_USER_HOME, {recursive: true});

await makeBundle(path.join(here, "www"), {quick: process.argv.includes("--quick")});

step("Android project");
if (!existsSync(path.join(here, "node_modules", "@capacitor", "cli"))) {
  if (!run("npm", ["install"], here, env)) fail("npm install failed in wrappers/android");
}
if (!existsSync(project) && !run("npx", ["cap", "add", "android"], here, env))
  fail("couldn't make the Android project");
writeFileSync(path.join(project, "local.properties"), `sdk.dir=${sdk.replace(/\\/g, "/")}\n`);

// Additions to the Android project's manifest, each made once.
const manifestFile = path.join(project, "app/src/main/AndroidManifest.xml");
let manifest = readFileSync(manifestFile, "utf8");
const addOnce = (marker, where, text) => {
  if (manifest.includes(marker)) return;
  if (!manifest.includes(where)) fail(`couldn't find ${where} in AndroidManifest.xml`);
  manifest = manifest.replace(where, text + where);
};
addOnce(
  "android.permission.CAMERA",
  "</manifest>",
  `    <uses-permission android:name="android.permission.CAMERA" />\n`,
);
addOnce(
  'android:scheme="spoolstock"',
  "        </activity>",
  `            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="spoolstock" />
            </intent-filter>
            <meta-data android:name="android.app.shortcuts" android:resource="@xml/shortcuts" />
`,
);
writeFileSync(manifestFile, manifest);

// Home screen shortcuts: a long press on the app's icon.
const res = path.join(project, "app/src/main/res");
const SHORTCUTS = [
  ["scan", "Scan", "Scan a sticker"],
  ["add", "Add", "Add a spool"],
  ["log", "Log", "Log a print"],
  ["usage", "Usage", "Usage"],
];
mkdirSync(path.join(res, "xml"), {recursive: true});
writeFileSync(
  path.join(res, "xml", "shortcuts.xml"),
  `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
${SHORTCUTS.map(
  ([id]) => `    <shortcut android:shortcutId="${id}" android:enabled="true" android:icon="@mipmap/ic_launcher"
        android:shortcutShortLabel="@string/shortcut_${id}" android:shortcutLongLabel="@string/shortcut_${id}_long">
        <intent android:action="android.intent.action.VIEW" android:data="spoolstock://${id}"
            android:targetPackage="uk.jwilss.spoolstock" android:targetClass="uk.jwilss.spoolstock.MainActivity" />
    </shortcut>`,
).join("\n")}
</shortcuts>
`,
);
writeFileSync(
  path.join(res, "values", "shortcuts.xml"),
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
${SHORTCUTS.map(([id, short, long]) => `    <string name="shortcut_${id}">${short}</string>\n    <string name="shortcut_${id}_long">${long}</string>`).join("\n")}
</resources>
`,
);

step("Icons");
if (!run("npx", ["capacitor-assets", "generate", "--android"], here, env)) fail("couldn't make the icons");

step("Building the APK");
if (!run("npx", ["cap", "sync", "android"], here, env)) fail("Capacitor couldn't copy the app in");
const gradle = path.join(project, process.platform === "win32" ? "gradlew.bat" : "gradlew");
if (!run(gradle, ["assembleDebug"], project, env)) fail("Gradle couldn't build the APK");
const target = path.join(dist, "Spool Stock.apk");
copyFileSync(path.join(project, "app/build/outputs/apk/debug/app-debug.apk"), target);
console.log(`\nDone: ${path.relative(root, target)}`);
