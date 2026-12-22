/**
 * What a page's own renderer shows in a frame, for the harness (`app/main.tsx`, as its
 * `srcdoc`) and the specs, which serve it at `ELSEWHERE` too: two stops, `First in the
 * frame` and `Last in the frame`, with enough between them to scroll. Buttons, as
 * WebKit's Tab passes links by.
 */
export const FRAME = `<!doctype html>
<html lang="en">
  <head>
    <title>A view of the page's own</title>
    <style>
      body { margin: 1rem; font-family: system-ui, sans-serif; }
      p { height: 150vh; }
    </style>
  </head>
  <body>
    <h1>A view of the page's own</h1>
    <button type="button">First in the frame</button>
    <p>It scrolls.</p>
    <button type="button">Last in the frame</button>
  </body>
</html>`;

/** The same on another site, so the browser keeps its frame apart from the page. */
export const ELSEWHERE = "https://frames.test/view.html";
