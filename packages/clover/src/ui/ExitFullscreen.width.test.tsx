import React from "react";
import { render } from "@testing-library/react";

import ExitFullscreen from "./ExitFullscreen";

/*
 * The way out of full screen tells the row of controls beside it how wide it is, and by
 * the time it shows: told by the observer alone, the row was sized twice in one frame,
 * after its own observers had been told of the first, and Safari 15.4 gave the page an
 * error for it ("ResizeObserver loop completed with undelivered notifications.").
 */
it("says its width as it comes, before any observer is told, and takes it back", () => {
  const width = vi
    .spyOn(HTMLElement.prototype, "offsetWidth", "get")
    .mockReturnValue(122);
  const told = () => host.style.getPropertyValue("--clover-canvas-exit-width");
  const { container, rerender } = render(<ExitFullscreen hidden />);
  const host = container;
  expect(told()).toBe("");

  rerender(<ExitFullscreen hidden={false} />);
  expect(told()).toBe("122px");

  rerender(<ExitFullscreen hidden />);
  expect(told()).toBe("");
  width.mockRestore();
});
