// Tells the page it's inside the Windows app, and gives it one narrow ability: sending its filaments to OrcaSlicer.
const {contextBridge, ipcRenderer} = require("electron");
const version = (process.argv.find(a => a.startsWith("--spool-stock-version=")) || "").split("=")[1] || "";
contextBridge.exposeInMainWorld("spoolStockDesktop", {
  version,
  orca: {
    version: 3,
    write: (files, opts) => ipcRenderer.invoke("orca-write", files, opts),
    restore: () => ipcRenderer.invoke("orca-restore"),
  },
});
