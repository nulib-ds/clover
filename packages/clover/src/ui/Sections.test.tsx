import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import React from "react";

import { createPortal } from "react-dom";

import { useSectionActions } from "./sectionContext";
import { Sections as HeldSections, type SectionsLayout } from "./Sections";

/** Sections as the Panel holds them: the section open in its state, the first to start. */
function Sections(
  props: Omit<
    React.ComponentProps<typeof HeldSections>,
    "value" | "onValueChange"
  >,
) {
  const [value, setValue] = React.useState<string | null>(
    props.items[0]?.value ?? null,
  );
  return <HeldSections {...props} value={value} onValueChange={setValue} />;
}

const mounts: string[] = [];
function Body({ name }: { name: string }) {
  React.useEffect(() => {
    mounts.push(name);
  }, [name]);
  return <p>{name} body</p>;
}

const items = ["About", "Contents", "Notes"].map((name) => ({
  value: name.toLowerCase(),
  label: name,
  content: <Body name={name} />,
}));

const Layout = ({ layout }: { layout: SectionsLayout }) => (
  <Sections items={items} layout={layout} label="Information" />
);

beforeEach(() => {
  mounts.length = 0;
});

/** Content with a control of its own, put beside its heading where there is room. */
function WithAction() {
  const actions = useSectionActions();
  const control = <button type="button">Choose</button>;
  return (
    <>
      {actions ? createPortal(control, actions) : control}
      <p>Body</p>
    </>
  );
}

describe("Sections", () => {
  it("gives a section's content a place beside its heading as an accordion's box, none as a tab", () => {
    const sections = [
      { value: "one", label: "One", content: <WithAction /> },
      { value: "two", label: "Two", content: <p>Two</p> },
    ];
    const { rerender } = render(
      <Sections items={sections} layout="accordion" />,
    );
    const choose = screen.getByRole("button", { name: "Choose" });
    const heading = screen
      .getByRole("button", { name: "One" })
      .closest(".clover-sections-heading")!;
    // After the heading, before the region: in reading and tab order between them.
    expect(heading.nextElementSibling).toContainElement(choose);
    expect(screen.getByRole("region", { name: "One" })).not.toContainElement(
      choose,
    );
    // Shown only while its section is open.
    fireEvent.click(screen.getByRole("button", { name: "Two" }));
    expect(heading.nextElementSibling).toHaveAttribute("hidden");

    rerender(<Sections items={sections} layout="tabs" />);
    fireEvent.click(screen.getByRole("tab", { name: "One" }));
    expect(screen.getByRole("tabpanel", { name: "One" })).toContainElement(
      screen.getByRole("button", { name: "Choose" }),
    );
  });

  describe("as tabs", () => {
    it("is a tablist of tabs, one panel open, one tab stop", () => {
      render(<Layout layout="tabs" />);
      const list = screen.getByRole("tablist", { name: "Information" });
      const tabs = within(list).getAllByRole("tab");
      expect(tabs.map((tab) => tab.getAttribute("aria-selected"))).toEqual([
        "true",
        "false",
        "false",
      ]);
      expect(tabs.map((tab) => tab.tabIndex)).toEqual([0, -1, -1]);
      // Their row scrolls where they are many, and is no stop for it (WCAG 2.4.7).
      expect(list).toHaveAttribute("tabindex", "-1");
      expect(screen.getByRole("tabpanel", { name: "About" })).toHaveTextContent(
        "About body",
      );
      expect(screen.queryByText("Contents body")).toBeNull();
    });

    it("selects as the arrow keys move, and wraps", () => {
      render(<Layout layout="tabs" />);
      const [about, , notes] = screen.getAllByRole("tab");
      fireEvent.keyDown(about, { key: "ArrowLeft" });
      expect(notes).toHaveFocus();
      expect(notes).toHaveAttribute("aria-selected", "true");
      expect(screen.getByText("Notes body")).toBeVisible();
    });
  });

  describe("as an accordion", () => {
    it("keeps a lone box open: nothing else could open in its place", () => {
      const { container } = render(
        <Sections items={items.slice(0, 1)} layout="accordion" />,
      );
      const about = screen.getByRole("button", { name: "About" });
      expect(about).toHaveAttribute("aria-expanded", "true");
      expect(about).toHaveAttribute("aria-disabled", "true");
      // Its chevron points up, dimmed with its button, which cannot close it.
      expect(
        container.querySelector(".clover-sections-chevron"),
      ).toHaveAttribute("data-open", "true");
      fireEvent.click(about);
      expect(about).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByRole("region", { name: "About" })).toBeVisible();
    });

    describe("measuring the headings and the room", () => {
      /** A ResizeObserver whose sizes a test reports. */
      class Observer {
        static all: Observer[] = [];
        targets: Element[] = [];
        disconnected = false;
        constructor(readonly callback: ResizeObserverCallback) {
          Observer.all.push(this);
        }
        observe(target: Element) {
          this.targets.push(target);
        }
        unobserve(target: Element) {
          this.targets = this.targets.filter((each) => each !== target);
        }
        disconnect() {
          this.disconnected = true;
        }
        /** Border-box heights, for the targets given (all of them by default). */
        report(heights: number[], targets = this.targets) {
          this.callback(
            targets.map((target, index) => ({
              target,
              borderBoxSize: [{ blockSize: heights[index], inlineSize: 200 }],
            })) as unknown as ResizeObserverEntry[],
            this as unknown as ResizeObserver,
          );
        }
      }

      beforeEach(() => {
        Observer.all = [];
        vi.stubGlobal("ResizeObserver", Observer);
      });
      afterEach(() => {
        vi.unstubAllGlobals();
      });

      /** The observers measuring headings (an open box's own controls have another). */
      const headingObservers = () =>
        Observer.all.filter((each) =>
          each.targets.some((target) =>
            target.classList.contains("clover-sections-heading"),
          ),
        );

      /** Each box's heading, measured, as its section's own controls read it. */
      const own = (container: HTMLElement) =>
        [
          ...container.querySelectorAll<HTMLElement>(".clover-sections-item"),
        ].map((box) => box.style.getPropertyValue("--clover-sections-own"));

      /** The sections in a pane of their own (JSDOM lays nothing out: the line is set). */
      const inPane = (layout: SectionsLayout = "accordion") => (
        <div data-testid="pane" style={{ overflowY: "auto" }}>
          <style>{`.clover-sections { line-height: 20px; }`}</style>
          <Sections items={items} layout={layout} />
        </div>
      );

      // WCAG 1.4.12: a label wraps, and its section's controls keep beside it.
      it("writes each heading's height on its box, as its label wraps", () => {
        const { container } = render(<Layout layout="accordion" />);
        expect(headingObservers()).toHaveLength(1);
        const [observer] = headingObservers();
        expect(observer.targets).toEqual([
          ...container.querySelectorAll(".clover-sections-heading"),
        ]);

        observer.report([40, 50.5, 40]);
        expect(own(container)).toEqual(["40px", "50.5px", "40px"]);

        // One label rewraps onto two lines: only it is reported, and only its box follows.
        observer.report([70], [observer.targets[0]]);
        expect(own(container)).toEqual(["70px", "50.5px", "40px"]);
      });

      // WCAG 1.4.10 and 1.4.12: the open box keeps room for its text, or they run on.
      it("gives the open section a box of its own while the room holds two lines of it", () => {
        const { container, rerender } = render(inPane());
        const pane = screen.getByTestId("pane");
        const list = container.querySelector<HTMLElement>(".clover-sections")!;
        let room = 200;
        let grows = false;
        // What the pane shows; one that grows with what it holds shows all of it.
        Object.defineProperty(pane, "clientHeight", {
          get: () => (grows ? parseFloat(list.style.height) || 0 : room),
        });
        const fit = () => [
          list.hasAttribute("data-fit"),
          list.style.getPropertyValue("--clover-sections-room"),
        ];
        const [observer] = headingObservers();
        // The pane is watched, with the headings.
        expect(observer.targets[0]).toBe(pane);
        const headings = observer.targets.slice(1);

        // 200 less 130 of headings leaves 70: two lines and more.
        observer.report([40, 50, 40], headings);
        expect(fit()).toEqual([true, "200px"]);

        // A label wraps: 30 left, less than two lines, so they run on in the pane.
        observer.report([80], [headings[0]]);
        expect(fit()).toEqual([false, ""]);

        // The pane grows: room again.
        room = 300;
        observer.report([300], [pane]);
        expect(fit()).toEqual([true, "300px"]);

        // A pane not laid out decides nothing.
        room = 0;
        observer.report([0], [pane]);
        expect(fit()).toEqual([true, "300px"]);

        // A pane that grows with what it holds holds nothing to a height: the page does.
        grows = true;
        window.dispatchEvent(new Event("resize"));
        expect(observer.targets).not.toContain(pane);
        expect(fit()).toEqual([false, ""]);

        // As tabs, the row of tabs is what stays over the open box.
        grows = false;
        room = 200;
        rerender(inPane("tabs"));
        const row = container.querySelector(".clover-sections-tabs")!;
        const tabs = Observer.all.find((each) => each.targets.includes(row))!;
        expect(tabs.targets).toEqual([pane, row]);
        tabs.report([40], [row]);
        expect(fit()).toEqual([true, "200px"]);
      });

      // WCAG 1.4.10: zoomed in, a short window leaves the open box too little room.
      it("lets the sections run on in their pane on a short screen", () => {
        let short = true;
        vi.stubGlobal("matchMedia", (query: string) => ({
          media: query,
          get matches() {
            return short && query === "(max-height: 32rem)";
          },
        }));
        const { container } = render(inPane());
        Object.defineProperty(screen.getByTestId("pane"), "clientHeight", {
          value: 400,
        });
        const list = container.querySelector<HTMLElement>(".clover-sections")!;
        headingObservers()[0].report([400, 40, 40, 40]);
        expect(list).not.toHaveAttribute("data-fit");

        // Taller again, measured as the window changes.
        short = false;
        window.dispatchEvent(new Event("resize"));
        expect(list).toHaveAttribute("data-fit");
      });

      it("measures afresh when the sections change, and leaves nothing behind as tabs", () => {
        const { container, rerender } = render(
          <Sections items={items.slice(0, 2)} layout="accordion" />,
        );
        headingObservers()[0].report([40, 40]);
        rerender(<Sections items={items} layout="accordion" />);
        expect(headingObservers()[0].disconnected).toBe(true);
        const [, again] = headingObservers();
        expect(again.targets).toHaveLength(3);
        again.report([40, 40, 40]);
        expect(own(container)).toEqual(["40px", "40px", "40px"]);

        rerender(<Sections items={items} layout="tabs" />);
        expect(again.disconnected).toBe(true);
        expect(headingObservers()).toHaveLength(2);
        expect(own(container)).toEqual(["", "", ""]);
      });

      // WCAG 2.1.1: the keyboard scrolls the open box where nothing in it takes focus.
      it("makes the open box a stop of its own while it scrolls, and only then", () => {
        render(<Layout layout="accordion" />);
        const region = screen.getByRole("region", { name: "About" });
        let holds = 100;
        Object.defineProperties(region, {
          scrollHeight: { get: () => holds },
          clientHeight: { value: 300 },
        });
        // What is in it is watched, as it changes size or arrives.
        const content = Observer.all.find((each) =>
          each.targets.includes(region.firstElementChild!),
        )!;
        content.report([100]);
        expect(region).not.toHaveAttribute("tabindex");

        holds = 900;
        content.report([900]);
        expect(region).toHaveAttribute("tabindex", "0");

        holds = 300;
        content.report([300]);
        expect(region).not.toHaveAttribute("tabindex");

        // Another opens: what is in it is measured in turn, and the closed one keeps none.
        holds = 900;
        content.report([900]);
        fireEvent.click(screen.getByRole("button", { name: "Contents" }));
        expect(content.disconnected).toBe(true);
        expect(region).not.toHaveAttribute("tabindex");
        expect(
          Observer.all.some((each) =>
            each.targets.some(
              (target) => target.textContent === "Contents body",
            ),
          ),
        ).toBe(true);
      });
    });

    // WCAG 2.4.11: Firefox moves nothing for what takes focus in sight in part.
    it("brings what takes the keyboard's focus whole into the open box", () => {
      const links = ["About", "Contents"].map((name) => ({
        value: name.toLowerCase(),
        label: name,
        content: <a href={`#${name}`}>{name} link</a>,
      }));
      render(<Sections items={links} layout="accordion" />);
      const region = screen.getByRole("region", { name: "About" });
      const link = screen.getByRole("link", { name: "About link" });
      for (const element of [region, link]) element.scrollIntoView = vi.fn();
      let shows = true;
      for (const element of [region, link])
        vi.spyOn(element, "matches").mockImplementation(
          (selector: string) => selector === ":focus-visible" && shows,
        );

      act(() => link.focus());
      expect(link.scrollIntoView).toHaveBeenCalledWith({
        block: "nearest",
        inline: "nearest",
      });

      // A press's focus, which does not show, and the box itself, move nothing.
      act(() => link.blur());
      shows = false;
      act(() => link.focus());
      region.tabIndex = 0;
      shows = true;
      act(() => region.focus());
      expect(link.scrollIntoView).toHaveBeenCalledTimes(1);
      expect(region.scrollIntoView).not.toHaveBeenCalled();
    });

    // JSDOM lays nothing out, so the stylesheet is read; e2e/specs/sections.spec.ts looks.
    it("lets a label wrap, and scrolls the open section in a box of its own under it", () => {
      const css = readFileSync(resolve(__dirname, "Sections.css"), "utf8");
      const rule = (selector: string) =>
        css.match(
          new RegExp(
            `\\n${selector.replace(/[.[\]"*]/g, "\\$&")} \\{([^}]*)\\}`,
          ),
        )?.[1] ?? "";
      const accordion = '.clover-sections[data-layout="accordion"]';
      const label = rule(`${accordion} .clover-sections-label`);
      expect(label).toMatch(/overflow-wrap: anywhere;/);
      expect(label).not.toMatch(/nowrap|ellipsis|overflow: hidden/);
      const heading = rule(`${accordion} .clover-sections-heading`);
      expect(heading).not.toMatch(/(^|\s)height:/);
      // Nothing passes under a heading, so it needs no ground of its own.
      expect(heading).not.toMatch(/sticky|background/);
      expect(heading).toMatch(/flex: none;/);
      // The open box gives way to the room, and scrolls, keeping focus `s` from its edges.
      const open = rule(".clover-sections[data-fit] .clover-sections-panel");
      expect(open).toMatch(/flex: 0 1 auto;/);
      expect(open).toMatch(/min-height: 0;/);
      expect(open).toMatch(/overflow-y: auto;/);
      expect(open).toMatch(/scroll-padding-block: var\(--clover-space-s\);/);
    });

    it("is a heading per section; opening one closes the others, and one stays open", () => {
      render(<Layout layout="accordion" />);
      expect(screen.queryByRole("tablist")).toBeNull();
      const headings = screen.getAllByRole("heading", { level: 3 });
      expect(headings.map((heading) => heading.textContent)).toEqual([
        "About",
        "Contents",
        "Notes",
      ]);
      const about = screen.getByRole("button", { name: "About" });
      const contents = screen.getByRole("button", { name: "Contents" });
      expect(about).toHaveAttribute("aria-expanded", "true");
      expect(contents).toHaveAttribute("aria-expanded", "false");

      fireEvent.click(contents);
      expect(contents).toHaveAttribute("aria-expanded", "true");
      expect(about).toHaveAttribute("aria-expanded", "false");
      expect(screen.getByText("About body")).not.toBeVisible();
      expect(
        screen.getByRole("region", { name: "Contents" }),
      ).toHaveTextContent("Contents body");

      // The open one cannot be closed: pressing it keeps it open, and it says so.
      expect(contents).toHaveAttribute("aria-disabled", "true");
      expect(about).not.toHaveAttribute("aria-disabled");
      // The open one's chevron points up, a closed one's down: told by shape, not color.
      expect(
        contents.querySelector(".clover-sections-chevron"),
      ).toHaveAttribute("data-open", "true");
      expect(
        about.querySelector(".clover-sections-chevron"),
      ).not.toHaveAttribute("data-open");
      fireEvent.click(contents);
      expect(contents).toHaveAttribute("aria-expanded", "true");
      expect(screen.getAllByRole("region")).toHaveLength(1);
    });

    it("moves between headings by arrow without opening them", () => {
      render(<Layout layout="accordion" />);
      const about = screen.getByRole("button", { name: "About" });
      const contents = screen.getByRole("button", { name: "Contents" });
      fireEvent.keyDown(about, { key: "ArrowDown" });
      expect(contents).toHaveFocus();
      expect(contents).toHaveAttribute("aria-expanded", "false");
    });
  });

  // WCAG 2.4.3: a section that goes with focus in it hands focus to the open one.
  it("hands focus to the open section when the focused one goes", () => {
    const { rerender } = render(
      <HeldSections
        items={items}
        layout="accordion"
        value="notes"
        onValueChange={() => {}}
      />,
    );
    const notes = screen.getByRole("button", { name: "Notes" });
    notes.focus();
    expect(notes).toHaveFocus();
    rerender(
      <HeldSections
        items={items.slice(0, 2)}
        layout="accordion"
        value="notes"
        onValueChange={() => {}}
      />,
    );
    expect(screen.getByRole("button", { name: "About" })).toHaveFocus();
  });

  it("mounts a section's content when it first opens, and keeps it", () => {
    render(<Layout layout="tabs" />);
    expect(mounts).toEqual(["About"]);
    fireEvent.click(screen.getByRole("tab", { name: "Contents" }));
    fireEvent.click(screen.getByRole("tab", { name: "About" }));
    expect(mounts).toEqual(["About", "Contents"]);
    // Still there, hidden, rather than mounted afresh.
    expect(screen.getByText("Contents body")).not.toBeVisible();
  });

  it("keeps what is open when the layout changes", () => {
    const { rerender } = render(<Layout layout="tabs" />);
    fireEvent.click(screen.getByRole("tab", { name: "Notes" }));
    rerender(<Layout layout="accordion" />);
    expect(screen.getByRole("button", { name: "Notes" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(screen.getByRole("button", { name: "About" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    // Nothing that had been shown is mounted again.
    expect(mounts).toEqual(["About", "Notes"]);
  });
});

describe("Sections, tabs that do not fit", () => {
  /*
   * jsdom lays nothing out: the row is given a width and a scroll of its own, which the
   * row measures in the next frame.
   */
  const overflow = async (row: HTMLElement, scrollLeft: number) => {
    Object.defineProperties(row, {
      clientWidth: { configurable: true, value: 200 },
      scrollWidth: { configurable: true, value: 500 },
      scrollLeft: { configurable: true, writable: true, value: scrollLeft },
    });
    await act(async () => {
      fireEvent.scroll(row);
      await new Promise((frame) => requestAnimationFrame(frame));
    });
  };

  it("keeps the tabs in one row, its arrows hidden while they fit", () => {
    render(<Layout layout="tabs" />);
    const row = screen.getByRole("tablist", { name: "Information" });
    expect(within(row).getAllByRole("tab")).toHaveLength(3);
    const arrows = document.querySelectorAll<HTMLButtonElement>(
      ".clover-sections-scroll-prev, .clover-sections-scroll-next",
    );
    expect(arrows).toHaveLength(2);
    arrows.forEach((arrow) => expect(arrow).not.toBeVisible());
    // The arrows are not tabs: none sits in the tab list.
    expect(row.querySelector("[class*=scroll]")).toBeNull();
  });

  it("shows an arrow at an end with tabs past it, out of the tab order and the tree", async () => {
    render(<Layout layout="tabs" />);
    const row = screen.getByRole("tablist", { name: "Information" });
    await overflow(row, 0);
    const next = document.querySelector<HTMLButtonElement>(
      ".clover-sections-scroll-next",
    )!;
    const prev = document.querySelector<HTMLButtonElement>(
      ".clover-sections-scroll-prev",
    )!;
    expect(next.hidden).toBe(false);
    expect(prev.hidden).toBe(true);
    expect(next).toHaveAttribute("aria-hidden", "true");
    expect(next.tabIndex).toBe(-1);
    expect(next.closest("[data-more]")).toHaveAttribute("data-more", "end");

    await overflow(row, 150);
    expect(prev.hidden).toBe(false);
    expect(next.closest("[data-more]")).toHaveAttribute(
      "data-more",
      "start end",
    );
  });
});
