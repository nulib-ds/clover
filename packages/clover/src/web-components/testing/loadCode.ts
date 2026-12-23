/**
 * The code the elements' tests draw with, loaded before a file's first test, in its
 * `beforeAll`. Each element loads its own the first time one is on a page, and its parts
 * theirs, which Vite turns as each is asked for: over a second for a Body's on a busy
 * machine, longer than a test's `findBy…` or `waitFor` gives. In hand already, what a
 * test waits for is what it is about. What a file is to see load, or not load, is its
 * own: `viewer.test.tsx` holds which stylesheet comes with what, and does without this.
 */
export const loadCode = () =>
  Promise.all([
    import("../host"),
    import("../elements/part"),
    import("../elements/root"),
    import("../elements/label"),
    import("../elements/body"),
    import("../elements/canvas"),
    import("../elements/items"),
    import("../elements/panel"),
    import("../elements/split"),
    import("../elements/status"),
    import("../elements/toggle"),
    import("../elements/controls"),
    import("../elements/renderers"),
    import("../../components/Canvas/AnnotationState"),
    import("../../components/Canvas/Connected"),
    import("../../components/Canvas/ImageControls"),
    import("../../components/Canvas/LoadedCanvas"),
    import("../../components/Split/ownFloating"),
    import("../../components/Split/shutting"),
    import("../../components/Annotations/Annotations"),
    import("../../components/Contents/Contents"),
    import("../../components/Panel/About"),
    import("../../components/Search/Search"),
  ]);

/** How long that may take, in milliseconds: it is waited for itself, however busy it is. */
export const LOADING = 60_000;
