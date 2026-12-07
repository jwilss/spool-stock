// Serves the app's own copy of the site to its window, on this PC only.
//
// The exe carries the whole site in its app folder (made by build.mjs), so it never needs the website.
// The window loads it from http://127.0.0.1:<port>: a normal web address, so sign-in, saved data,
// the camera and the clipboard all work as they do in a browser. The port stays the same between runs,
// because the browser keeps sign-in and saved data per address.
const http = require("http");
const net = require("net");
const fs = require("fs");
const path = require("path");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
};

/** Turns a request path into a file inside root, or null for anything outside it or not a plain path. */
function fileFor(root, urlPath) {
  let rel;
  try {
    rel = decodeURIComponent(urlPath.split("?")[0].split("#")[0]);
  } catch {
    return null;
  }
  if (rel.includes("\0") || rel.includes("\\")) return null;
  if (rel.endsWith("/")) rel += "index.html";
  const full = path.resolve(root, "." + rel);
  if (full !== root && !full.startsWith(root + path.sep)) return null;
  return full;
}

/** Answers one request: GET or HEAD of a file in root, never cached, so a rebuilt exe shows its new files at once. */
function handle(root, req, res) {
  const head = {"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"};
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, head).end();
    return;
  }
  const file = fileFor(root, req.url);
  let stat = null;
  try {
    stat = file && fs.statSync(file);
  } catch {}
  if (!stat || !stat.isFile()) {
    res.writeHead(404, {...head, "Content-Type": "text/plain"}).end("Not found");
    return;
  }
  res.writeHead(200, {
    ...head,
    "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream",
    "Content-Length": stat.size,
  });
  if (req.method === "HEAD") res.end();
  else fs.createReadStream(file).pipe(res);
}

/** True if something already answers on 127.0.0.1:port. Windows lets two programs listen on one port, so ask first. */
function taken(port) {
  return new Promise(resolve => {
    const socket = net.connect({port, host: "127.0.0.1"});
    const done = answer => {
      socket.destroy();
      resolve(answer);
    };
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
    socket.setTimeout(1000, () => done(false));
  });
}

/** Starts the server on 127.0.0.1, trying the given port first and the next few if it's taken. Resolves to its address. */
async function start(root, port, tries = 10) {
  root = path.resolve(root);
  const server = http.createServer((req, res) => handle(root, req, res));
  for (let p = port; p < port + tries; p++) {
    if (await taken(p)) continue;
    const listening = await new Promise((resolve, reject) => {
      server.once("error", e => (e.code === "EADDRINUSE" ? resolve(false) : reject(e)));
      server.listen(p, "127.0.0.1", () => resolve(true));
    });
    if (listening) return {server, origin: `http://127.0.0.1:${p}`};
  }
  throw new Error(`ports ${port} to ${port + tries - 1} are all in use`);
}

module.exports = {start, fileFor};
