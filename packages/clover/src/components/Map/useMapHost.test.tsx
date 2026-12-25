import { render } from "@testing-library/react";
import React, { useState } from "react";

import { useMapHost } from "./useMapHost";

function Place({
  value,
  filling,
}: {
  value: string | false;
  filling: boolean;
}) {
  const [map, setMap] = useState<HTMLElement | null>(null);
  useMapHost(map, "data-map-in", value, filling);
  return (
    <div className="clover-canvas" data-place={filling ? "swapped" : undefined}>
      <div data-map-host="">
        <div ref={setMap} />
      </div>
    </div>
  );
}

describe("useMapHost", () => {
  it("says a map is in on what lays it, and on the Canvas it fills", () => {
    const { container, rerender } = render(<Place value={false} filling />);
    const canvas = container.firstElementChild!;
    const host = canvas.firstElementChild!;
    const said = () => [
      host.getAttribute("data-map-in"),
      canvas.getAttribute("data-map-in"),
    ];
    expect(said()).toEqual([null, null]);
    rerender(<Place value="ready" filling />);
    expect(said()).toEqual(["ready", "ready"]);
    // Small again, in its box: the Canvas is back.
    rerender(<Place value="ready" filling={false} />);
    expect(said()).toEqual(["ready", null]);
    rerender(<Place value={false} filling={false} />);
    expect(said()).toEqual([null, null]);
  });

  // Hidden without it, what lays the map would refuse the focus a child of it takes then.
  it("says so all along as the two trade places", () => {
    const { container, rerender } = render(<Place value="ready" filling />);
    const host = container.querySelector("[data-map-host]")!;
    const removed = vi.spyOn(host, "removeAttribute");
    rerender(<Place value="ready" filling={false} />);
    expect(removed).not.toHaveBeenCalled();
    expect(host).toHaveAttribute("data-map-in", "ready");
  });
});
