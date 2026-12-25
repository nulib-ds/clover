import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { following } from "./useFollowFocus";

/*
 * Focus that follows a control as it moves (`useFollowFocus.ts`), a frame at a time, each
 * frame shown when the test says.
 */
let frames: Map<number, FrameRequestCallback>;

/** The next frame, and `count` of them. */
const frame = (count = 1) => {
  for (let shown = 0; shown < count; shown++) {
    const due = [...frames.values()];
    frames.clear();
    for (const callback of due) callback(0);
  }
};

const button = (name: string) => {
  const element = document.createElement("button");
  element.textContent = name;
  document.body.append(element);
  return element;
};

/** A press on what takes no focus, as a browser makes it: focus goes to the page. */
const pressElsewhere = () => {
  document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  (document.activeElement as HTMLElement).blur();
};

beforeEach(() => {
  let id = 0;
  frames = new Map();
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.set(++id, callback);
    return id;
  });
  vi.stubGlobal("cancelAnimationFrame", (handle: number) =>
    frames.delete(handle),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("following", () => {
  it("gives focus to the control in its new place, however late it is there", () => {
    const old = button("Hide");
    old.focus();
    let moved: HTMLElement | null = null;
    following().to(() => moved);
    frame();
    old.remove();
    frame(5);
    expect(document.activeElement).toBe(document.body);
    moved = button("Show");
    frame();
    expect(document.activeElement).toBe(moved);
  });

  it("leaves focus a person puts elsewhere meanwhile", () => {
    const old = button("Hide");
    const own = button("Next");
    old.focus();
    following().to(() => old);
    frame();
    own.focus();
    frame(40);
    expect(document.activeElement).toBe(own);
  });

  // An entry pressed just after the button that opens its list: focus taken back to the
  // button scrolled the page, and the entry was gone from under the pointer.
  it("leaves the page to a press made on it while it waits", () => {
    const toggle = button("Annotations");
    toggle.focus();
    const focus = vi.spyOn(toggle, "focus");
    following().to(() => toggle);
    frame(5);
    pressElsewhere();
    frame(40);
    expect(focus).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(document.body);
  });

  it("follows from the press that began it, and from a later one", () => {
    const old = button("Hide");
    const { to } = following();
    pressElsewhere();
    to(() => old);
    frame();
    expect(document.activeElement).toBe(old);

    // A press while one waits is no part of the next.
    pressElsewhere();
    to(() => null);
    pressElsewhere();
    to(() => old);
    frame();
    expect(document.activeElement).toBe(old);
  });

  // A press that moves no focus (a control that keeps it from moving) leaves it on what
  // has gone from sight: never there (WCAG 2.4.3), and the page holds still under it.
  it("takes focus from what is hidden after a press, without a scroll", () => {
    const pane = document.createElement("div");
    document.body.append(pane);
    const old = button("Hide");
    pane.append(old);
    old.focus();
    let moved: HTMLElement | null = null;
    following().to(() => moved);
    frame();
    pane.hidden = true;
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    moved = button("Show");
    const focus = vi.spyOn(moved, "focus");
    frame();
    expect(document.activeElement).toBe(moved);
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  // As its layout is drawn, before the Root gives the lost focus to its view.
  it("gives focus to the control at once where it has moved, waiting no frame", () => {
    const old = button("Hide");
    old.focus();
    let shown: HTMLElement = old;
    const follow = following();
    follow.to(() => shown);
    old.remove();
    shown = button("Show");
    follow.now();
    expect(document.activeElement).toBe(shown);
    expect(frames.size).toBe(0);

    // Done: a later draw asks for nothing.
    shown.blur();
    follow.now();
    expect(document.activeElement).toBe(document.body);
  });

  it("waits, as the layout is drawn, for a control that has not moved or cannot take focus yet", () => {
    const old = button("Hide");
    let shown: HTMLElement | null = old;
    const follow = following();
    follow.now();
    // Safari gives a button no focus as it is pressed.
    follow.to(() => shown);
    follow.now();
    expect(document.activeElement).toBe(document.body);

    old.remove();
    shown = null;
    follow.now();
    expect(document.activeElement).toBe(document.body);

    const moved = button("Show");
    moved.disabled = true;
    shown = moved;
    follow.now();
    frame();
    expect(document.activeElement).toBe(document.body);
    moved.disabled = false;
    frame();
    expect(document.activeElement).toBe(moved);
  });

  it("leaves focus to another where the control never comes, but for a person's own", () => {
    const elsewhere = button("The view");
    const follow = following();
    const otherwise = vi.fn(() => elsewhere.focus());
    follow.to(() => null, otherwise);
    frame(20);
    expect(otherwise).not.toHaveBeenCalled();
    frame(20);
    expect(document.activeElement).toBe(elsewhere);

    const mine = button("Mine");
    for (const put of [
      () => mine.focus(),
      // A press on what takes no focus, which leaves it on the page.
      () => window.dispatchEvent(new Event("pointerdown")),
    ]) {
      elsewhere.blur();
      follow.to(() => null, otherwise);
      put();
      frame(40);
      mine.blur();
    }
    // Nor where a later follow, or the layout, takes over.
    follow.to(() => null, otherwise);
    follow.cancel();
    frame(40);
    expect(otherwise).toHaveBeenCalledTimes(1);
  });

  it("listens for a press only while it waits", () => {
    const listening = new Set<unknown>();
    vi.spyOn(window, "addEventListener").mockImplementation((_, listener) => {
      listening.add(listener);
    });
    vi.spyOn(window, "removeEventListener").mockImplementation(
      (_, listener) => {
        listening.delete(listener);
      },
    );
    const old = button("Hide");
    const follow = following();

    follow.to(() => old);
    follow.to(() => old);
    expect(listening.size).toBe(1);
    frame();
    expect(document.activeElement).toBe(old);
    expect(listening.size).toBe(0);

    // Never there: it gives up.
    old.blur();
    follow.to(() => null);
    frame(40);
    expect(frames.size).toBe(0);
    expect(listening.size).toBe(0);

    follow.to(() => old);
    follow.cancel();
    expect(frames.size).toBe(0);
    expect(listening.size).toBe(0);
  });
});
