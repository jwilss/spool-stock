// spoolstock:// links, which new stickers hold and the Orca plugin's Stock view opens. Windows hands them to the exe
// on its command line, and main.js turns each one into the part of the address after #.
const SCHEME = "spoolstock";
/** The spoolstock:// link among the exe's command line arguments, if there is one. */
const linkIn = argv => (argv || []).find(a => typeof a === "string" && a.toLowerCase().startsWith(SCHEME + "://"));
/** spoolstock://s0012 or spoolstock://loc-top-shelf (or a view, like spoolstock://scan) becomes the part after #. */
const hashFor = link => {
  if (
    !String(link || "")
      .toLowerCase()
      .startsWith(SCHEME + "://")
  )
    return "";
  const rest = String(link)
    .slice(SCHEME.length + 3)
    .replace(/^\/+|\/+$/g, "")
    .replace(/^#/, "");
  return /^[a-z0-9-]{1,80}$/i.test(rest) ? rest.toLowerCase() : "";
};
module.exports = {SCHEME, linkIn, hashFor};
