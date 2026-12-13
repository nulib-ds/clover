/**
 * The viewer app as one HTML file. A stand-in here, which says only what it is, so the
 * tests and a typecheck need no build: the package's build fills it with the app it has
 * just built from `viewer/` (`build/viewer-html.mjs`).
 */
const html: string =
  '<!doctype html><html lang="en"><head><meta charset="utf-8" /><title>Clover IIIF Viewer</title></head><body></body></html>';

export default html;
