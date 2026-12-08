// Builds the Windows app: one exe with its own copy of the app, so it never needs a website.
//
//   npm run exe              everything, then dist\Spool Stock.exe
//   npm run exe -- --quick   skip refreshing the catalogue and use the committed copy
//   npm run exe -- --bundle  only make wrappers\windows\app, without packing the exe
//
// tools/bundle.mjs makes the app copy in wrappers\windows\app (git-ignored, as it has the Firebase key in it),
// with the Orca plugin added so the exe can hand out its updates. Then electron-builder packs it, and the exe
// is copied to dist\Spool Stock.exe.
import {copyFileSync, existsSync} from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {makeBundle, dist, root, run, step, fail} from "../../tools/bundle.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
await makeBundle(path.join(here, "app"), {quick: process.argv.includes("--quick"), plugin: true});
if (process.argv.includes("--bundle")) process.exit(0);

step("Packing the exe");
if (!existsSync(path.join(here, "node_modules", "electron"))) {
  if (!run("npm", ["install"], here)) fail("npm install failed in wrappers/windows");
}
if (!run("npx", ["electron-builder", "--win", "portable", "--publish", "never"], here)) fail("electron-builder failed");
const target = path.join(dist, "Spool Stock.exe");
try {
  copyFileSync(path.join(dist, "exe-build", "SpoolStock.exe"), target);
} catch (e) {
  fail(`couldn't replace ${path.relative(root, target)}. Close Spool Stock and run it again. (${e.code})`);
}
console.log(`\nDone: ${path.relative(root, target)}`);
