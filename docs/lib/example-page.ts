/*
 * What a framed example's page is made of (`app/examples/stylesheets/[page]`, the Styling
 * pages' examples, `app/examples/i18n/[page]`, the i18n page's, and
 * `app/examples/split/[page]`, `/test/split`'s as web components): a page of its own in
 * a frame, with none of the docs' styles and its own copy of Clover, from the elements in
 * the package's build (`/examples/clover/…`). Plain strings, written into each page's HTML.
 */

/*
 * The docs page around the frame, read as the frame's page opens (Mat, 2026-11-07: "send
 * in the consuming page font family and accent color"), from the same origin, before the
 * Viewer draws, so nothing changes under it: its font (the homepage's Font family), with
 * the `@font-face` rules that define it, as `next/font` names its families for the docs
 * alone; its accent (the homepage's Color, `--accent-9` on the docs' root) in the steps
 * the docs mix from it on a light page, read off a mark of theirs given that accent
 * (`[data-page-theme]`, `docs/styles/tokens.css`), as this page is light whatever the
 * docs' is; its headings as the docs set them (their family, weight and tracking, and a
 * title's size and lines for its level in an example, `[data-example]`,
 * `docs/styles/tokens.css`; Mat, 2026-11-07: "maybe we are not passing down some other
 * font treatments from the docs?"); and its higher-contrast mode (`data-high-contrast`),
 * which an accent that cannot carry white text turns on (WCAG 1.4.3). Opened alone, the
 * page keeps its own. `?level=` sets its title's level.
 */
export const HOST = `(function () {
  var host;
  try {
    host = window.parent !== window && window.parent.document;
  } catch (error) {
    return;
  }
  if (!host) return;
  var view = host.defaultView;
  var root = document.documentElement;
  var unquote = function (name) {
    return name.trim().replace(/^["']|["']$/g, "");
  };
  var font = view.getComputedStyle(host.body).fontFamily;
  var rootSize = parseFloat(view.getComputedStyle(host.documentElement).fontSize) || 16;
  var probes = host.createElement("div");
  probes.setAttribute("data-example", "");
  probes.style.cssText = "position:absolute;visibility:hidden;inset-inline-start:-100vw";
  var bare = host.createElement("h2");
  bare.textContent = "Aa";
  probes.append(bare);
  var titles = ["h1", "h2", "h3", "h4", "h5", "h6"].map(function (tag) {
    var title = host.createElement(tag);
    title.className = "clover-title";
    title.textContent = "Aa";
    probes.append(title);
    return title;
  });
  host.body.append(probes);
  var heading = view.getComputedStyle(bare);
  var relative = function (value, size) {
    var number = parseFloat(value);
    return isNaN(number) ? value : number / size;
  };
  var headings =
    "h1, h2, h3, h4, h5, h6 { font-family: " + heading.fontFamily + "; font-weight: " +
    heading.fontWeight + "; letter-spacing: " +
    (heading.letterSpacing === "normal"
      ? "normal"
      : relative(heading.letterSpacing, parseFloat(heading.fontSize)) + "em") + "; }";
  titles.forEach(function (title) {
    var computed = view.getComputedStyle(title);
    var size = parseFloat(computed.fontSize);
    headings +=
      "\\n" + title.tagName.toLowerCase() + ":is(.clover-label, .clover-title) { font-size: " +
      size / rootSize + "rem; line-height: " + relative(computed.lineHeight, size) + "; }";
  });
  probes.remove();
  var families = (font + "," + heading.fontFamily).split(",").map(unquote);
  var faces = [];
  var walk = function (rules, base) {
    for (var i = 0; i < rules.length; i++) {
      var rule = rules[i];
      if (rule.cssRules) walk(rule.cssRules, base);
      else if (
        rule.cssText.indexOf("@font-face") === 0 &&
        families.indexOf(unquote(rule.style.getPropertyValue("font-family"))) !== -1
      )
        faces.push(
          rule.cssText.replace(/url\\((["']?)([^"')]+)\\1\\)/g, function (_, quote, url) {
            return 'url("' + new URL(url, base).href + '")';
          }),
        );
    }
  };
  for (var i = 0; i < host.styleSheets.length; i++) {
    var sheet = host.styleSheets[i];
    try {
      walk(sheet.cssRules, sheet.href || host.baseURI);
    } catch (error) {}
  }
  var style = document.createElement("style");
  style.textContent =
    faces.join("\\n") + "\\nbody { font-family: " + font + "; }\\n" + headings;
  document.head.append(style);
  var probe = host.createElement("div");
  probe.setAttribute("data-page-theme", "");
  probe.hidden = true;
  var page = view.getComputedStyle(host.documentElement);
  ["--accent-9", "--accent-text-share"].forEach(function (name) {
    var value = page.getPropertyValue(name).trim();
    if (value) probe.style.setProperty(name, value);
  });
  host.body.append(probe);
  var steps = view.getComputedStyle(probe);
  [
    "--clover-color-accent",
    "--clover-color-accent-text",
    "--clover-color-accent-muted",
    "--clover-color-accent-alt",
  ].forEach(function (name) {
    var value = steps.getPropertyValue(name).trim();
    if (value) root.style.setProperty(name, value);
  });
  probe.remove();
  root.toggleAttribute(
    "data-high-contrast",
    host.documentElement.hasAttribute("data-high-contrast"),
  );
})();`;

/** The catalog, from the site's own mocks, wherever the site is served. */
export const CATALOG = `new URL("../../mocks/paged/manifest.json", location.href).href`;

/**
 * A Viewer over the resource a script's expression gives, its title at the level the frame
 * asks for, one below the heading over it.
 */
export const viewerOver = (
  resource: string,
) => `<clover-viewer fill></clover-viewer>
    <script>
      var viewer = document.querySelector("clover-viewer");
      var level = new URLSearchParams(location.search).get("level");
      if (/^[2-6]$/.test(level || "")) viewer.setAttribute("heading-level", level);
      viewer.setAttribute("iiif-content", ${resource});
    </script>`;

/** The Viewer over the catalog. */
export const VIEWER = viewerOver(CATALOG);

/**
 * For a page whose own script adds its Viewer: the Viewer as tall as the frame (`fill`),
 * its title at the level the frame asks for, given as it is added, before it draws.
 */
export const VIEWER_ADDED = `<script>
      new MutationObserver(function (records, observer) {
        var viewer = document.querySelector("clover-viewer");
        if (!viewer) return;
        observer.disconnect();
        var level = new URLSearchParams(location.search).get("level");
        viewer.setAttribute("fill", "");
        if (/^[2-6]$/.test(level || "")) viewer.setAttribute("heading-level", level);
      }).observe(document.body, { childList: true });
    </script>`;
