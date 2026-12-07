// Builds the Windows app: one exe with its own copy of the site, so it never needs the website.
//
//   npm run exe              everything, then dist\Spool Stock.exe
//   npm run exe -- --quick   skip refreshing the catalogue and use the committed copy
//   npm run exe -- --bundle  only make wrappers\windows\app, without packing the exe
//
// Steps:
//   1. Copy site\ to wrappers\windows\app (git-ignored), leaving out the service worker and the Orca plugin.
//   2. Put the Firebase key in its config.js, from private\firebase-api-key.txt or FIREBASE_API_KEY.
//   3. Rebuild the filament catalogue from the same sources the website uses (cloned into dist\catalogue-sources).
//   4. Download the Google fonts into the app, so it looks right with no signal (kept in dist\fonts).
//   5. Note when and from which commit it was built, for the foot of Setup.
//   6. Pack it with electron-builder and copy the exe to dist\Spool Stock.exe.
import {cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, copyFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import path from "node:path";
import {fileURLToPath} from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const dist = path.join(root, "dist");
const app = path.join(here, "app");
const quick = process.argv.includes("--quick");
const bundleOnly = process.argv.includes("--bundle");

const step = text => console.log(`\n== ${text}`);
const fail = text => {
  console.error(`\nStopped: ${text}`);
  process.exit(1);
};
/** Runs a command, showing its output. Returns true if it worked. */
const run = (cmd, args, cwd = root) => {
  const quoted = args.map(a => (/[\s"]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a));
  return spawnSync(cmd, quoted, {cwd, stdio: "inherit", shell: true}).status === 0;
};
mkdirSync(dist, {recursive: true});

// 1. The site
step("Copying the site");
rmSync(app, {recursive: true, force: true});
cpSync(path.join(root, "site"), app, {
  recursive: true,
  filter: src => !["sw.js", "spool_stock.py"].includes(path.basename(src)),
});

// 2. The Firebase key
const keyFile = path.join(root, "private", "firebase-api-key.txt");
const key = (process.env.FIREBASE_API_KEY || (existsSync(keyFile) ? readFileSync(keyFile, "utf8") : "")).trim();
if (!key) fail(`put the Firebase web API key in ${path.relative(root, keyFile)}`);
const configFile = path.join(app, "config.js");
let config = readFileSync(configFile, "utf8");
if (!config.includes("__FIREBASE_API_KEY__")) fail("site/config.js has lost its __FIREBASE_API_KEY__ placeholder");
config = config.replace("__FIREBASE_API_KEY__", key);

// 3. The catalogue, from SpoolmanDB, the Open Filament Database and OrcaSlicer's filament library
const sources = path.join(dist, "catalogue-sources");
const REPOS = [
  ["spoolmandb", "https://github.com/Donkie/SpoolmanDB.git"],
  ["ofd", "https://github.com/OpenFilamentCollective/open-filament-database.git"],
  ["orca", "https://github.com/OrcaSlicer/OrcaSlicer.git", "resources/profiles/OrcaFilamentLibrary"],
];
/** Clones a source the first time, and brings it up to date after that. Only the latest commit is kept. */
function refresh([name, url, sparse]) {
  const dir = path.join(sources, name);
  if (!existsSync(path.join(dir, ".git"))) {
    rmSync(dir, {recursive: true, force: true});
    const extra = sparse ? ["--filter=blob:none", "--sparse"] : [];
    if (!run("git", ["clone", "--depth", "1", ...extra, url, dir])) return false;
    if (sparse && !run("git", ["-C", dir, "sparse-checkout", "set", sparse])) return false;
    return true;
  }
  return (
    run("git", ["-C", dir, "fetch", "--depth", "1", "origin"]) &&
    run("git", ["-C", dir, "reset", "--hard", "FETCH_HEAD"])
  );
}
// Like the website, it falls back to the committed copy if the refresh fails or is skipped.
if (!quick) {
  step("Refreshing the filament catalogue");
  mkdirSync(sources, {recursive: true});
  const fresh =
    REPOS.every(refresh) &&
    run("node", [
      "tools/build-catalogue.mjs",
      path.join(sources, "spoolmandb"),
      path.join(app, "catalogue.json"),
      path.join(sources, "ofd"),
      path.join(sources, "orca"),
    ]);
  if (!fresh) {
    console.log("Couldn't refresh the catalogue, so the committed copy is used.");
    copyFileSync(path.join(root, "site", "catalogue.json"), path.join(app, "catalogue.json"));
  }
}

// 4. Fonts
step("Fonts");
const indexFile = path.join(app, "index.html");
let index = readFileSync(indexFile, "utf8");
const fontLink = index.match(/<link rel="stylesheet" href="(https:\/\/fonts\.googleapis\.com\/css2\?[^"]+)">/);
const fontCache = path.join(dist, "fonts");
if (fontLink) {
  try {
    // Google only sends woff2 to browsers it knows, so ask as one.
    const UA =
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
    let css = await (await fetch(fontLink[1].replace(/&amp;/g, "&"), {headers: {"User-Agent": UA}})).text();
    if (!css.includes("@font-face")) throw new Error("no fonts in Google's answer");
    rmSync(fontCache, {recursive: true, force: true});
    mkdirSync(fontCache, {recursive: true});
    let n = 0;
    for (const [whole, url] of [...css.matchAll(/url\((https:[^)]+)\)/g)]) {
      const name = `f${n++}${path.extname(new URL(url).pathname) || ".woff2"}`;
      const body = Buffer.from(await (await fetch(url)).arrayBuffer());
      writeFileSync(path.join(fontCache, name), body);
      css = css.replace(whole, `url(${name})`);
    }
    writeFileSync(path.join(fontCache, "fonts.css"), css);
    console.log(`Downloaded ${n} font files.`);
  } catch (e) {
    console.log(`Couldn't download the fonts (${e.message}), so the last copy is used.`);
  }
  if (existsSync(path.join(fontCache, "fonts.css"))) {
    cpSync(fontCache, path.join(app, "fonts"), {recursive: true});
    index = index.replace(fontLink[0], '<link rel="stylesheet" href="fonts/fonts.css">');
    index = index.replace(/<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com">\r?\n?/, "");
  } else console.log("No fonts saved yet, so the app uses Google's while online.");
}
writeFileSync(indexFile, index);

// 5. When and from what it was built
const commit = spawnSync("git", ["rev-parse", "--short", "HEAD"], {cwd: root, encoding: "utf8"}).stdout.trim();
const dirty = spawnSync("git", ["status", "--porcelain", "site"], {cwd: root, encoding: "utf8"}).stdout.trim();
config += `window.SPOOL_CONFIG.build = ${JSON.stringify({at: new Date().toISOString(), commit: commit + (dirty ? "+" : "")})};\n`;
writeFileSync(configFile, config);
console.log(`\nApp copy ready in ${path.relative(root, app)} (${readdirSync(app).length} files and folders).`);
if (bundleOnly) process.exit(0);

// 6. The exe
step("Packing the exe");
if (!existsSync(path.join(here, "node_modules", "electron"))) {
  if (!run("npm", ["install"], here)) fail("npm install failed in wrappers/windows");
}
if (!run("npx", ["electron-builder", "--win", "portable", "--publish", "never"], here)) fail("electron-builder failed");
const exe = path.join(dist, "exe-build", "SpoolStock.exe");
const target = path.join(dist, "Spool Stock.exe");
try {
  copyFileSync(exe, target);
} catch (e) {
  fail(`couldn't replace ${path.relative(root, target)}. Close Spool Stock and run it again. (${e.code})`);
}
console.log(`\nDone: ${path.relative(root, target)}`);
