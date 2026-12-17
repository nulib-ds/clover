/*
 * What a `Logo` needs to blend its logos into the page (`blend.ts`), loaded once for the
 * page with the first logo to blend, so a page with none loads none of it.
 */
export type Blend = typeof import("./blend");
let loading: Promise<Blend> | undefined;
let loaded: Blend | undefined;

/** How long a logo stays out of sight while it is read: its code, or a copy, fetched. */
export const READ_WAIT = 3000;

/** The blend's code, once it has come: `undefined` until then. */
export const blendCode = () => loaded;

/** Loads it, once for the page. One that fails to come is tried again by the next logo. */
export const loadBlend = () =>
  (loading ??= import("./blend").then(
    (module) => (loaded = module),
    (error: unknown) => {
      loading = undefined;
      throw error;
    },
  ));
