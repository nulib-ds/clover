/*
 * What a Split needs to float panes of its own (`ownFloating.ts`), loaded once for the
 * page the first time one does. Apart from what a Body or a Panel in a Split reads
 * (`useFloats.ts`), as only a Split loads it.
 */
type OwnFloating = typeof import("./ownFloating");
let loading: Promise<OwnFloating> | undefined;
let loaded: OwnFloating | undefined;

/**
 * What a Split needs to float panes of its own (`ownFloating.ts`), once it has come:
 * `undefined` until then. What a Split draws for a pane floating over the others reads
 * it there, as no pane floats until it has come.
 */
export const ownFloating = () => loaded;

/**
 * Loads it, once for the page, the first time a Split floats panes of its own. One that
 * fails to come is tried again by the next such Split.
 */
export const loadOwnFloating = () =>
  (loading ??= import("./ownFloating").then(
    (module) => (loaded = module),
    (error: unknown) => {
      loading = undefined;
      throw error;
    },
  ));
