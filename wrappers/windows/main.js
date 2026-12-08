// Spool Stock for Windows: the whole app in one exe, with no website behind it.
//
// How it fits together:
//   - app/      the exe's own copy of the app, fonts, catalogue and Orca plugin, made by build.mjs (npm run exe).
//   - serve.js  serves app/ to the window on 127.0.0.1, so it runs as it would in a browser. The Orca plugin
//               fetches its updates from there too, so they arrive while the exe is open.
//   - spoolstock:// links (new stickers, the plugin's Stock view) open here: the exe registers itself for
//     them, and spoolstock://s0012 opens #s0012.
//   - preload.js gives the page one narrow extra: writing filament presets into OrcaSlicer (orca.js).
// Only Firebase (sign-in and your data) is reached over the internet.
const {app, BrowserWindow, shell, session, ipcMain, dialog} = require("electron");
const fs = require("fs");
const path = require("path");
const {writePresets, restoreList} = require("./orca");
const {start} = require("./serve");
const {SCHEME, linkIn, hashFor} = require("./links");

// Sign-in and saved data are kept per address, so the port stays put. 7341 is Mesh Hound's.
const PORT = 7342;
const ROOT = path.join(__dirname, "app");
let origin = "";
let win = null;

/** Shows what a spoolstock:// link points at, in the open window. */
function openLink(link) {
  const hash = hashFor(link);
  if (!win || !hash) return;
  win.webContents.executeJavaScript(`location.hash = ${JSON.stringify(hash)}`).catch(() => {});
}

/** Opens anything outside the app in the normal browser, and only web links. */
const openOutside = url => {
  if (/^https?:\/\//i.test(url)) shell.openExternal(url);
};

function open() {
  win = new BrowserWindow({
    width: 1200,
    height: 820,
    autoHideMenuBar: true,
    backgroundColor: "#101518",
    title: "Spool Stock",
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      sandbox: true,
      additionalArguments: [`--spool-stock-version=${app.getVersion()}`],
    },
  });
  win.webContents.setWindowOpenHandler(({url}) => {
    openOutside(url);
    return {action: "deny"};
  });
  // Links that would take the window away from the app open in the browser instead.
  win.webContents.on("will-navigate", (event, url) => {
    if (url.startsWith(origin + "/")) return;
    event.preventDefault();
    openOutside(url);
  });
  const hash = hashFor(linkIn(process.argv));
  win.loadURL(origin + "/" + (hash ? "#" + hash : ""));
}

const fromApp = event => {
  const from = event.senderFrame && event.senderFrame.url;
  return !!origin && !!from && from.startsWith(origin + "/");
};
ipcMain.handle("orca-write", (event, files, opts) => {
  if (!fromApp(event)) return {error: "Not allowed from this page."};
  try {
    return writePresets(app.getPath("appData"), files, opts);
  } catch (e) {
    return {error: "Couldn't write to Orca's folder: " + e.message};
  }
});
ipcMain.handle("orca-restore", event => {
  if (!fromApp(event)) return {error: "Not allowed from this page."};
  try {
    return restoreList(app.getPath("appData"));
  } catch (e) {
    return {error: "Couldn't restore Orca's list: " + e.message};
  }
});

// One window only: opening the exe again brings the open one to the front.
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", (event, argv) => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
    openLink(linkIn(argv));
  });
  // The portable exe unpacks itself somewhere new each time, so links are sent to the exe file itself.
  if (app.isPackaged) {
    const exe = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
    app.setAsDefaultProtocolClient(SCHEME, exe, []);
  }
  app.whenReady().then(async () => {
    if (!fs.existsSync(path.join(ROOT, "index.html"))) {
      dialog.showErrorBox("Spool Stock", "This build has no copy of the app in it. Build it with npm run exe.");
      app.quit();
      return;
    }
    // The camera for scanning, and the clipboard for Copy list. Nothing else.
    const allowed = new Set(["media", "clipboard-sanitized-write"]);
    session.defaultSession.setPermissionRequestHandler((wc, permission, done) => done(allowed.has(permission)));
    try {
      ({origin} = await start(ROOT, PORT));
    } catch (e) {
      dialog.showErrorBox("Spool Stock", "Couldn't start: " + e.message);
      app.quit();
      return;
    }
    open();
  });
  app.on("window-all-closed", () => app.quit());
}
