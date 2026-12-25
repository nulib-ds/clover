/**
 * Test helper: what is `inert` takes no focus, as in a browser; jsdom knows nothing of it.
 * Returns what puts jsdom's own back.
 */
export function heedInert() {
  const { focus } = HTMLElement.prototype;
  HTMLElement.prototype.focus = function (options) {
    if (!this.closest("[inert]")) focus.call(this, options);
  };
  return () => {
    HTMLElement.prototype.focus = focus;
  };
}
