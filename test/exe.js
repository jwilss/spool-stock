// Checks the Windows exe's file server and spoolstock:// links, and the website's offline worker. Run: node test/exe.js
const {start, fileFor} = require("../wrappers/windows/serve.js");
const fs = require("fs"),
  os = require("os"),
  path = require("path"),
  http = require("http");
const ok = (c, m) => {
  console.log((c ? "PASS " : "FAIL ") + m);
  if (!c) process.exitCode = 1;
};
const get = (origin, p, method = "GET") =>
  new Promise((resolve, reject) => {
    const req = http.request(origin + p, {method}, res => {
      let body = "";
      res.on("data", d => (body += d));
      res.on("end", () => resolve({status: res.statusCode, headers: res.headers, body}));
    });
    req.on("error", reject);
    req.end();
  });

(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "exe"));
  fs.writeFileSync(path.join(root, "index.html"), "<p>app</p>");
  fs.mkdirSync(path.join(root, "fonts"));
  fs.writeFileSync(path.join(root, "fonts", "f0.woff2"), "font");
  fs.writeFileSync(path.join(path.dirname(root), "secret.txt"), "nope");

  ok(fileFor(root, "/../secret.txt") === null, "refuses a path that leaves the app folder");
  ok(fileFor(root, "/%2e%2e/secret.txt") === null, "refuses an encoded path that leaves the app folder");
  ok(fileFor(root, "/a%5c..%5c..%5csecret.txt") === null, "refuses backslashes");
  ok(fileFor(root, "/%E0%A4%A") === null, "refuses a broken address");

  const {server, origin} = await start(root, 47342);
  const second = await start(root, 47342);
  ok(second.origin === "http://127.0.0.1:47343", "moves to the next port when one is taken");
  second.server.close();

  let r = await get(origin, "/");
  ok(
    r.status === 200 && r.body === "<p>app</p>" && /text\/html/.test(r.headers["content-type"]),
    "serves index.html for /",
  );
  ok(r.headers["cache-control"] === "no-store", "is never cached, so a rebuilt exe shows its new files");
  r = await get(origin, "/fonts/f0.woff2?x=1#y");
  ok(r.status === 200 && r.headers["content-type"] === "font/woff2", "serves fonts with their type");
  r = await get(origin, "/missing.js");
  ok(r.status === 404, "404 for a missing file");
  r = await get(origin, "/fonts");
  ok(r.status === 404, "404 for a folder");
  r = await get(origin, "/index.html", "POST");
  ok(r.status === 405, "only answers GET and HEAD");
  r = await get(origin, "/index.html", "HEAD");
  ok(r.status === 200 && r.body === "", "answers HEAD without a body");
  server.close();

  // spoolstock:// links handed to the exe
  const {linkIn, hashFor} = require("../wrappers/windows/links.js");
  ok(linkIn(["exe", "--flag", "spoolstock://s0012"]) === "spoolstock://s0012", "finds the link on the command line");
  ok(linkIn(["exe"]) === undefined, "no link when the exe is opened normally");
  ok(
    hashFor("spoolstock://s0012") === "s0012" &&
      hashFor("SPOOLSTOCK://S0012/") === "s0012" &&
      hashFor("spoolstock://loc-top-shelf") === "loc-top-shelf" &&
      hashFor("spoolstock://scan") === "scan",
    "a link opens that spool, storage or view",
  );
  ok(
    hashFor("spoolstock://../evil") === "" && hashFor("spoolstock://a b") === "" && hashFor("https://x/#s0012") === "",
    "anything odd is ignored",
  );

  // The website keeps its offline worker; the apps' copies leave it out and never register it.
  const html = fs.readFileSync(path.join(__dirname, "..", "site", "index.html"), "utf8");
  ok(
    /serviceWorker" in navigator && !IS_DESKTOP && !IS_APP/.test(html),
    "only the website registers the offline worker",
  );
  ok(/const IS_DESKTOP = !!window\.spoolStockDesktop/.test(html), "the app knows when it's inside the exe");
  const bundle = fs.readFileSync(path.join(__dirname, "..", "tools", "bundle.mjs"), "utf8");
  ok(/"sw\.js"/.test(bundle), "the apps' copies leave the offline worker out");
  const main = fs.readFileSync(path.join(__dirname, "..", "wrappers", "windows", "main.js"), "utf8");
  ok(
    !/github\.io/.test(main) && /setAsDefaultProtocolClient\(SCHEME/.test(main),
    "the exe never loads the website, and opens spoolstock:// links",
  );
  const ignore = fs.readFileSync(path.join(__dirname, "..", ".gitignore"), "utf8");
  ok(
    ignore.split(/\r?\n/).includes("/wrappers/windows/app/"),
    "the exe's copy of the site (with the key in it) is git-ignored",
  );
})();
