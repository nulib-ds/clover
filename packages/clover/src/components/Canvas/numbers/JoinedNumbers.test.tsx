import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { StrictMode, useState } from "react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import Annotations, {
  type CanvasAnnotation,
  type PlacedAnnotation,
  placeAnnotations,
} from "../Annotations";
import { Numbers } from "./Numbers";
import { readSvgShape } from "../../../core/svg-shape";
import { arrowTo } from "../../../ui/testing/radios";

/*
 * Numbers that would overlap, as one control that works as a select does (Mat,
 * 2026-12-21). Which are joined, and where they stand, is `marks.test.tsx`'s; this is the
 * control, in a view 1000 × 800 where a number is 26px and each figure of it 7px wide.
 */
const CANVAS = "https://example.org/canvas/1";

/** Three lines, a box apart from them, two lines more, and one round the first: 1–3, 5–6. */
const NOTES: [name: string, xywh: string][] = [
  ["First", "300,100,300,12"],
  ["Second", "300,112,300,12"],
  ["Third", "300,124,300,12"],
  ["Apart", "300,300,300,40"],
  ["Fifth", "300,500,300,12"],
  ["Sixth", "300,512,300,12"],
  ["Around", "200,60,600,400"],
];

const placed = placeAnnotations(
  NOTES.map(([value, xywh]) => ({
    annotation: {
      id: value,
      type: "Annotation",
      motivation: ["commenting"],
      body: { type: "TextualBody", value, language: "en" },
      target: `${CANVAS}#xywh=${xywh}`,
    } as unknown as CanvasAnnotation["annotation"],
    targetIndex: 0,
  })),
  (rect) => rect,
  readSvgShape,
);
const numbers = new Map(placed.map(({ id }, index) => [id, index + 1]));

/** What of a renderer the numbers read: its viewport in a Canvas's figure, and its zoom. */
function view() {
  const figure = document.createElement("figure");
  figure.className = "clover-canvas";
  const host = document.createElement("div");
  host.className = "clover-canvas-viewport";
  host.tabIndex = 0;
  Object.defineProperties(host, {
    clientWidth: { value: 1000 },
    clientHeight: { value: 800 },
  });
  figure.append(host);
  document.body.append(figure);
  const heard = new Set<() => void>();
  let zoom = 1;
  return {
    host,
    overlays: null,
    invalidate: () => undefined,
    getCamera: () => ({ zoom }),
    getZoomLimits: () => ({ home: 1 }),
    getHomeBounds: () => ({ x: 0, y: 0, width: 1000, height: 800 }),
    on: (_: string, handler: () => void) => {
      heard.add(handler);
      return () => heard.delete(handler);
    },
    /** The view goes to this zoom, in one move, as a pick's does. */
    zoomTo: (next: number) => {
      zoom = next;
      act(() => heard.forEach((handler) => handler()));
    },
  };
}
let renderer: ReturnType<typeof view>;

/** The Canvas's hotspots and their numbers, active and picked as the Canvas keeps them. */
function Hotspots({
  onSelect,
  shown = placed,
}: {
  onSelect: (id: string) => void;
  shown?: PlacedAnnotation[];
}) {
  const [active, setActive] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <Annotations
      renderer={renderer as never}
      placed={shown}
      sceneVersion={1}
      active={active}
      selected={selected}
      toGoTo={selected}
      onActivate={setActive}
      onSelect={({ id }: PlacedAnnotation) => {
        setSelected(id);
        onSelect(id);
      }}
      numbers={(hotspots) => <Numbers {...hotspots} numbers={numbers} />}
    />
  );
}

/** Drawn as React's strict mode has it: each effect undone and done again as it mounts. */
function draw() {
  const onSelect = vi.fn();
  const hotspots = (shown?: PlacedAnnotation[]) => (
    <StrictMode>
      <Hotspots onSelect={onSelect} shown={shown} />
    </StrictMode>
  );
  const { rerender } = render(hotspots());
  return {
    onSelect,
    /** Only these of them there. */
    show: (shown?: PlacedAnnotation[]) => rerender(hotspots(shown)),
  };
}

const control = (name: string | RegExp) => screen.getByRole("button", { name });
const list = () => screen.queryByTestId("clover-canvas-annotation-joined-menu");
const hotspot = (name: string) => document.getElementById(name)!;
const radioOf = (name: string) => hotspot(name).querySelector("input")!;
const focused = () => document.activeElement as HTMLElement;
const marks = () => placed.map(({ id }) => hotspot(id).dataset.marked);

/**
 * Its list, once the focus is in it, which it takes in an effect of its own: on a busy
 * machine, a moment after the list is there. The first list to open may be over a second in
 * coming there, as React holds back what a Suspense waited for.
 */
async function open(name = "1–3 Annotations") {
  fireEvent.click(control(name));
  const group = await screen.findByRole("group", { name }, { timeout: 4_000 });
  await waitFor(() => expect(group).toContainElement(focused()));
  return group;
}

// Their list's code, which a page loads as one is first opened: loaded here, so how long
// that takes on a busy machine is no test's to wait for.
beforeAll(async () => {
  await import("./NumberMenu");
});

beforeEach(() => {
  renderer = view();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  const measured = (length: number) =>
    function (this: HTMLElement) {
      return this.className === "clover-canvas-annotation-measure" ? length : 0;
    };
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(
    measured(26),
  );
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(
    measured(70),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  renderer.host.parentElement!.remove();
});

describe("Joined numbers", () => {
  it("are one control for each lot that would overlap, named by all of them (WCAG 2.5.3)", () => {
    draw();
    const toolbar = screen.getByRole("toolbar", { name: "Annotations" });
    const controls = [...toolbar.querySelectorAll("button")];
    expect(controls.map((one) => one.textContent)).toEqual(["1–3", "5–6"]);
    expect(controls[0]).toHaveAccessibleName("1–3 Annotations");
    expect(controls[0]).toHaveAttribute("aria-expanded", "false");
    // One stop for the keyboard, after the hotspots.
    expect(controls.map((one) => one.tabIndex)).toEqual([0, -1]);
    expect(
      radioOf("Sixth").compareDocumentPosition(controls[0]) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // Their hotspots show none of their own, and still say theirs.
    expect(placed.map(({ id }) => hotspot(id).dataset.number)).toEqual([
      undefined,
      undefined,
      undefined,
      "4",
      undefined,
      undefined,
      "7",
    ]);
    expect(radioOf("Second")).toHaveAccessibleName("2 Second");
  });

  it("part into numbers as the view zooms in, and join again as it zooms out", () => {
    draw();
    renderer.zoomTo(3);
    expect(screen.queryByRole("toolbar")).toBeNull();
    expect(placed.map(({ id }) => hotspot(id).dataset.number)).toEqual([
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
    ]);
    renderer.zoomTo(1);
    expect(control("1–3 Annotations")).toBeVisible();
    expect(hotspot("First").dataset.number).toBeUndefined();
  });

  it("list their annotations by number, the focus in the list, and close by a second press", async () => {
    draw();
    const group = await open();
    expect(
      [...group.querySelectorAll("label")].map((one) => one.textContent),
    ).toEqual(["1 First", "2 Second", "3 Third"]);
    const button = control("1, 1–3 Annotations");
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById(button.getAttribute("aria-controls")!)).toBe(
      list(),
    );
    expect(group.querySelector("input")).toHaveFocus();
    fireEvent.click(button);
    expect(list()).toBeNull();
    expect(control("1–3 Annotations")).toHaveFocus();
    // And again, as strict mode undoes and does each of the list's effects as it opens.
    expect((await open()).querySelector("input")).toHaveFocus();
  });

  it("point at one after another by the arrows, and pick one by Enter, which gives its hotspot the focus", async () => {
    const { onSelect } = draw();
    const group = await open();
    const second = within(group).getByRole("radio", { name: /Second/ });
    arrowTo(second);
    expect(hotspot("Second").dataset.active).toBe("true");
    // The one pointed at, as a select shows its value: no wider or narrower for it.
    const button = control("2, 1–3 Annotations");
    expect(button).toHaveTextContent(/^2$/);
    expect(button).toHaveStyle({ minWidth: "47px" });
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.keyDown(second, { key: "Enter" });
    expect(onSelect.mock.calls).toEqual([["Second"]]);
    expect(list()).toBeNull();
    expect(radioOf("Second")).toBeChecked();
    expect(radioOf("Second")).toHaveFocus();
  });

  it("pick one by a press on it, once", async () => {
    const { onSelect } = draw();
    const third = within(await open()).getByRole("radio", { name: /Third/ });
    fireEvent.pointerDown(third.closest("label")!);
    fireEvent.click(third);
    expect(onSelect.mock.calls).toEqual([["Third"]]);
    expect(list()).toBeNull();
    expect(radioOf("Third")).toHaveFocus();
  });

  it("open by Space and Enter, and close by Escape and Tab, the focus on the button", async () => {
    const { onSelect } = draw();
    const button = control("1–3 Annotations");
    for (const [opens, closes] of [
      [" ", "Escape"],
      ["Enter", "Tab"],
    ]) {
      act(() => button.focus());
      fireEvent.keyDown(button, { key: opens });
      const group = await screen.findByRole("group", {
        name: "1–3 Annotations",
      });
      fireEvent.keyDown(group.querySelector("input")!, { key: closes });
      expect(list()).toBeNull();
      expect(button).toHaveFocus();
    }
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("go from one to the next by the arrows, and to the ends by Home and End", () => {
    draw();
    const [first, second] = [
      control("1–3 Annotations"),
      control("5–6 Annotations"),
    ];
    act(() => first.focus());
    fireEvent.keyDown(first, { key: "ArrowRight" });
    expect(second).toHaveFocus();
    expect([first.tabIndex, second.tabIndex]).toEqual([-1, 0]);
    fireEvent.keyDown(second, { key: "Home" });
    expect(first).toHaveFocus();
    fireEvent.keyDown(first, { key: "End" });
    expect(second).toHaveFocus();
  });

  it("mark the hotspots of all of them while pointed at or focused, and say they are listed while open", async () => {
    draw();
    const none = placed.map(() => undefined);
    const all = (as: string) => [as, as, as, ...none.slice(3)];
    const button = control("1–3 Annotations");
    fireEvent.pointerEnter(button);
    expect(marks()).toEqual(all("all"));
    fireEvent.pointerLeave(button);
    expect(marks()).toEqual(none);
    act(() => button.focus());
    expect(marks()).toEqual(all("all"));
    // Open, the one its list has the focus on is marked as any active one is, and the
    // popover that would say its words again keeps away (`Annotations.css`).
    await open();
    expect(marks()).toEqual(all("listed"));
    expect(hotspot("First").dataset.active).toBe("true");
  });

  it("show which of them is active on the picture", () => {
    draw();
    act(() => radioOf("Third").focus());
    expect(control("3, 1–3 Annotations")).toHaveTextContent(/^3$/);
    // It alone: nothing marks the others for it.
    expect(marks()).toEqual(placed.map(() => undefined));
  });

  it("lie over the box they stand on while it is active, and under any other's that is", () => {
    draw();
    const depth = () =>
      Number(control(/1–3 Annotations$/).parentElement!.style.zIndex);
    const over = () =>
      Math.max(
        ...placed.map(({ id }) =>
          Number(
            hotspot(id).style.getPropertyValue("--clover-annotation-depth"),
          ),
        ),
      );
    act(() => radioOf("Apart").focus());
    expect(depth()).toBeLessThan(over());
    act(() => radioOf("Around").focus());
    expect(depth()).toBeGreaterThan(over());
  });

  it("hand the focus to the view as they part with it, in the list or not (WCAG 2.4.3)", async () => {
    draw();
    act(() => control("5–6 Annotations").focus());
    renderer.zoomTo(3);
    await act(async () => undefined);
    expect(renderer.host).toHaveFocus();
    renderer.zoomTo(1);
    await open();
    renderer.zoomTo(3);
    await act(async () => undefined);
    expect(list()).toBeNull();
    expect(renderer.host).toHaveFocus();
  });

  it("let go of the one their list was on as a press elsewhere closes it", async () => {
    draw();
    await open();
    expect(hotspot("First").dataset.active).toBe("true");
    fireEvent.pointerDown(document.body);
    expect(list()).toBeNull();
    // Nothing points at it: neither its hotspot nor the numbers say so.
    expect(hotspot("First").dataset.active).not.toBe("true");
    expect(control("1–3 Annotations")).toHaveTextContent(/^1–3$/);
  });

  it("close their list as the view moves from under it, the focus on the button", async () => {
    draw();
    await open();
    // A pan, which parts none of them.
    renderer.zoomTo(1);
    expect(list()).toBeNull();
    expect(control("1–3 Annotations")).toHaveFocus();
  });

  it("stay closed as they are joined again, their list gone with them as they parted", async () => {
    const { show } = draw();
    await open();
    // As those that follow a recording come and go.
    show(placed.filter(({ id }) => !["First", "Second"].includes(id)));
    expect(list()).toBeNull();
    show();
    expect(control("1–3 Annotations")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(list()).toBeNull();
  });
});
