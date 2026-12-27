import { render } from "@testing-library/react";
import React from "react";

import { initCloverI18n } from "../../i18n";
import { PanelToggleButton } from "./PanelToggle";

beforeEach(() => initCloverI18n({ lng: "en" }));

const toggle = (side: "start" | "end", key: string = side) => (
  <PanelToggleButton
    key={key}
    side={side}
    open={false}
    onOpenChange={() => {}}
  />
);

/** What the row says of its toggles, by corner. */
const corners = (box: HTMLElement) => {
  const row = box.firstElementChild!;
  return [
    row.getAttribute("data-corner-start"),
    row.getAttribute("data-corner-end"),
  ];
};

describe("PanelToggleButton", () => {
  /*
   * The row's room for them, and their order, are styled by this (`Canvas.css`), in a
   * browser that reads no `:has()` too (N86).
   */
  it("says on the controls' row how many toggles each corner has", () => {
    const row = (...toggles: React.ReactNode[]) => (
      <div className="clover-canvas-controls">{toggles}</div>
    );
    const { container, rerender } = render(row(toggle("end")));
    expect(corners(container)).toEqual([null, "1"]);
    rerender(row(toggle("end"), toggle("end", "second"), toggle("start")));
    expect(corners(container)).toEqual(["1", "2"]);
    rerender(row(toggle("start")));
    expect(corners(container)).toEqual(["1", null]);
    rerender(row());
    expect(corners(container)).toEqual([null, null]);
  });

  it("says nothing on a page's own box", () => {
    const { container } = render(<div>{toggle("end")}</div>);
    expect(corners(container)).toEqual([null, null]);
  });
});
