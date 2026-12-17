/*
 * The sandbox page's script, after the MCP Apps reference host's (`sandbox.ts`): this
 * page is on another origin than the host's, served with the Content Security Policy.
 * It holds the frame the app runs in, writes the app's HTML into it, so the app's
 * document takes this page's policy, and passes messages between the host and the app.
 *
 * `?frame=srcdoc` gives the app's HTML as the frame's `srcdoc` instead of writing it, and
 * `?fullscreen=1` lets the frame go full screen, as the host's lets this page.
 * Every refusal the policy makes in the app's document is kept in `window.violations`,
 * for a test to read.
 */
const HOST = new URL(document.referrer).origin;
const SRCDOC = new URLSearchParams(location.search).get("frame") === "srcdoc";
const FULLSCREEN =
  new URLSearchParams(location.search).get("fullscreen") === "1";

const READY = "ui/notifications/sandbox-proxy-ready";
const RESOURCE = "ui/notifications/sandbox-resource-ready";

window.violations = [];
const watch = (target) =>
  target.addEventListener("securitypolicyviolation", (event) =>
    window.violations.push({
      directive: event.effectiveDirective,
      blocked: event.blockedURI,
      source: `${event.sourceFile}:${event.lineNumber}:${event.columnNumber}`,
    }),
  );

const inner = document.createElement("iframe");
inner.title = "Clover IIIF Viewer";
// As the specification has it: scripts and its own origin, and no downloads or new windows.
inner.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms");
// Before it is in the page: the document it holds is allowed what it was created with.
if (FULLSCREEN) inner.allow = "fullscreen";
document.body.append(inner);

/*
 * The frame's scheme, as Claude's frame service sets its own (`applyHostTheme` in its
 * page, read 2026-12-11): the host's theme, from the answer to the app's `ui/initialize`
 * and from each change, so a page in the host's scheme gets no backdrop of the
 * browser's own under it.
 */
const followTheme = (message) => {
  const theme =
    message?.result?.hostContext?.theme ??
    (message?.method === "ui/notifications/host-context-changed"
      ? message.params?.theme
      : undefined);
  if (theme === "light" || theme === "dark")
    document.documentElement.style.colorScheme = theme;
};

addEventListener("message", (event) => {
  if (event.source === parent) {
    if (event.origin !== HOST) return;
    followTheme(event.data);
    if (event.data?.method !== RESOURCE) {
      inner.contentWindow?.postMessage(event.data, "*");
      return;
    }
    const { html, sandbox } = event.data.params;
    if (typeof sandbox === "string") inner.setAttribute("sandbox", sandbox);
    if (SRCDOC) {
      inner.srcdoc = html;
      inner.addEventListener("load", () => watch(inner.contentWindow), {
        once: true,
      });
      return;
    }
    const doc = inner.contentDocument;
    doc.open();
    // After `open()`, which clears the window's listeners, and before the app's first script.
    watch(inner.contentWindow);
    doc.write(html);
    doc.close();
  } else if (event.source === inner.contentWindow) {
    if (event.origin !== location.origin) return;
    parent.postMessage(event.data, HOST);
  }
});

parent.postMessage({ jsonrpc: "2.0", method: READY, params: {} }, HOST);
