// Makes the copy of the app that the Windows exe and the Android app each carry, so neither needs a website.
// Used by wrappers/windows/build.mjs (npm run exe) and wrappers/android/build.mjs (npm run apk).
//
// Steps:
//   1. Copy site\ into the given folder, without the website's offline worker.
//   2. Put the Firebase key in its config.js, from private\firebase-api-key.txt or FIREBASE_API_KEY.
//   3. Rebuild the filament catalogue from SpoolmanDB, the Open Filament Database and OrcaSlicer's filament
//      library (cloned into dist\catalogue-sources), falling back to the committed copy. --quick skips this.
//   4. Download the Google fonts into it, so it looks right with no signal (last good copy kept in dist\fonts).
//   5. Add the Orca plugin, when asked, so the exe can hand out updates and the Download button works.
//   6. Note when and from which commit it was built, for the foot of Setup.
import {cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, copyFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import path from "node:path";
import {fileURLToPath} from "node:url";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const dist = path.join(root, "dist");

export const step = text => console.log(`\n== ${text}`);
export const fail = text => {
  console.error(`\nStopped: ${text}`);
  process.exit(1);
};
/** Runs a command, showing its output. Returns true if it worked. */
export const run = (cmd, args, cwd = root, env = process.env) => {
  const quote = a => (/[\s"]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);
  return spawnSync(quote(cmd), args.map(quote), {cwd, stdio: "inherit", shell: true, env}).status === 0;
};

const REPOS = [
  ["spoolmandb", "https://github.com/Donkie/SpoolmanDB.git"],
  ["ofd", "https://github.com/OpenFilamentCollective/open-filament-database.git"],
  ["orca", "https://github.com/OrcaSlicer/OrcaSlicer.git", "resources/profiles/OrcaFilamentLibrary"],
];
const sources = path.join(dist, "catalogue-sources");

/** Clones a catalogue source the first time, and brings it up to date after that. Only the latest commit is kept. */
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

/** Downloads the Google fonts the page links to into dist\fonts, keeping the last good copy if that fails. */
async function fetchFonts(cssUrl, cache) {
  try {
    // Google only sends woff2 to browsers it knows, so ask as one.
    const UA =
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
    let css = await (await fetch(cssUrl, {headers: {"User-Agent": UA}})).text();
    if (!css.includes("@font-face")) throw new Error("no fonts in Google's answer");
    const files = [];
    for (const [whole, url] of [...css.matchAll(/url\((https:[^)]+)\)/g)]) {
      const name = `f${files.length}${path.extname(new URL(url).pathname) || ".woff2"}`;
      files.push([name, Buffer.from(await (await fetch(url)).arrayBuffer())]);
      css = css.replace(whole, `url(${name})`);
    }
    rmSync(cache, {recursive: true, force: true});
    mkdirSync(cache, {recursive: true});
    for (const [name, body] of files) writeFileSync(path.join(cache, name), body);
    writeFileSync(path.join(cache, "fonts.css"), css);
    console.log(`Downloaded ${files.length} font files.`);
  } catch (e) {
    console.log(`Couldn't download the fonts (${e.message}), so the last copy is used.`);
  }
}

/** Makes the app copy in dest. Options: quick (skip the catalogue refresh), plugin (add spool_stock.py). */
export async function makeBundle(dest, {quick = false, plugin = false} = {}) {
  mkdirSync(dist, {recursive: true});

  step("Copying the app");
  rmSync(dest, {recursive: true, force: true});
  cpSync(path.join(root, "site"), dest, {
    recursive: true,
    filter: src => !["spool_stock.py", "sw.js"].includes(path.basename(src)),
  });

  const keyFile = path.join(root, "private", "firebase-api-key.txt");
  const key = (process.env.FIREBASE_API_KEY || (existsSync(keyFile) ? readFileSync(keyFile, "utf8") : "")).trim();
  if (!key) fail(`put the Firebase web API key in ${path.relative(root, keyFile)}`);
  const configFile = path.join(dest, "config.js");
  let config = readFileSync(configFile, "utf8");
  if (!config.includes("__FIREBASE_API_KEY__")) fail("site/config.js has lost its __FIREBASE_API_KEY__ placeholder");
  config = config.replace("__FIREBASE_API_KEY__", key);

  if (!quick) {
    step("Refreshing the filament catalogue");
    mkdirSync(sources, {recursive: true});
    const fresh =
      REPOS.every(refresh) &&
      run("node", [
        "tools/build-catalogue.mjs",
        path.join(sources, "spoolmandb"),
        path.join(dest, "catalogue.json"),
        path.join(sources, "ofd"),
        path.join(sources, "orca"),
      ]);
    if (!fresh) {
      console.log("Couldn't refresh the catalogue, so the committed copy is used.");
      copyFileSync(path.join(root, "site", "catalogue.json"), path.join(dest, "catalogue.json"));
    }
  }

  step("Fonts");
  const indexFile = path.join(dest, "index.html");
  let index = readFileSync(indexFile, "utf8");
  const fontLink = index.match(/<link rel="stylesheet" href="(https:\/\/fonts\.googleapis\.com\/css2\?[^"]+)">/);
  const fontCache = path.join(dist, "fonts");
  if (fontLink) {
    await fetchFonts(fontLink[1].replace(/&amp;/g, "&"), fontCache);
    if (existsSync(path.join(fontCache, "fonts.css"))) {
      cpSync(fontCache, path.join(dest, "fonts"), {recursive: true});
      index = index.replace(fontLink[0], '<link rel="stylesheet" href="fonts/fonts.css">');
      index = index.replace(/<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com">\r?\n?/, "");
    } else console.log("No fonts saved yet, so the app uses Google's while online.");
  }
  writeFileSync(indexFile, index);

  if (plugin)
    copyFileSync(path.join(root, "orca-plugin", "spoolstock", "spool_stock.py"), path.join(dest, "spool_stock.py"));

  const git = args => spawnSync("git", args, {cwd: root, encoding: "utf8"}).stdout.trim();
  const dirty = git(["status", "--porcelain", "site", "orca-plugin"]);
  const build = {at: new Date().toISOString(), commit: git(["rev-parse", "--short", "HEAD"]) + (dirty ? "+" : "")};
  config += `window.SPOOL_CONFIG.build = ${JSON.stringify(build)};\n`;
  writeFileSync(configFile, config);
  console.log(`\nApp copy ready in ${path.relative(root, dest)} (${readdirSync(dest).length} files and folders).`);
}
