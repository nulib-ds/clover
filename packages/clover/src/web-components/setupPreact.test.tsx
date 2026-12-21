/*
 * How an elements' test file ends (`../setupPreact.ts`): once Preact has run the effects
 * it has waiting, so none is left for a timer that outlives the file's jsdom.
 */
import { useEffect } from "react";
import { createRoot } from "react-dom/client";

import { effectsRun } from "../setupPreact";

afterEach(() => vi.unstubAllGlobals());

describe("The end of an elements' test file", () => {
  it("waits for Preact's effects where no frame comes, as when the file's jsdom has closed", async () => {
    /*
     * No frame: Preact's own timer alone runs the effects (`RAF_TIMEOUT`, preact/hooks).
     * If this fails on another Preact, that timer is longer now, and `FRAME_WAIT`
     * (`setupPreact.ts`) follows it.
     */
    vi.stubGlobal("requestAnimationFrame", () => 0);
    const ran = vi.fn();
    const Drawn = () => {
      useEffect(() => {
        ran();
      }, []);
      return null;
    };
    const root = createRoot(document.createElement("div"));
    root.render(<Drawn />);
    expect(ran).not.toHaveBeenCalled();

    await effectsRun();
    expect(ran).toHaveBeenCalledTimes(1);
    root.unmount();
  });
});
