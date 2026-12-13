/*
 * Starts the viewer app from the one HTML file it is built into (`single-file.mjs`).
 *
 * The app's modules are in the page as text, each in a script of a type no browser runs
 * (`data-file`), so a browser parses only those a view needs: the map, the stream player
 * and the 3D engine wait until something asks for them. A module is run by putting its
 * text in a script of the page's own, which a host's policy allows wherever it allows
 * the page's inline scripts at all, and SystemJS links it with the others (the modules
 * are built in its format). A file that must be fetched from an address, the map's
 * worker, is given one as a blob, for a host whose policy allows workers from blobs.
 */
(() => {
  /** Where the modules say they are: an address nothing can be fetched from. */
  const BASE = "clover-mcp:/";
  const here = document.currentScript;
  const nonce = here ? here.nonce : "";

  /** A file's text, from the script that holds it: read once, then let go. */
  const take = (name) => {
    const holder = document.querySelector(`script[data-file="${name}"]`);
    if (!holder) throw new Error(`The viewer has no file named ${name}.`);
    // As `single-file.mjs` wrote it: `~1` for a `<` that would end the script early.
    const text = holder.textContent.replace(/~[01]/g, (mark) =>
      mark === "~0" ? "~" : "<",
    );
    holder.remove();
    return text;
  };

  const loader = System.constructor.prototype;
  loader.resolve = (id, parent) => new URL(id, parent || BASE).href;
  loader.instantiate = function (address) {
    const script = document.createElement("script");
    if (nonce) script.nonce = nonce;
    script.text = `${take(address.slice(BASE.length))}\n//# sourceURL=${address}`;
    document.head.appendChild(script).remove();
    return this.getRegister(address);
  };

  const addresses = new Map();
  window.__cloverMcpAsset = (name) => {
    if (!addresses.has(name)) {
      const blob = new Blob([take(name)], { type: "text/javascript" });
      addresses.set(name, URL.createObjectURL(blob));
    }
    return addresses.get(name);
  };

  System.import("./__ENTRY__").catch((error) => {
    const status = document.getElementById("status");
    if (status) status.textContent = "The viewer could not start.";
    console.error(error);
  });
})();
