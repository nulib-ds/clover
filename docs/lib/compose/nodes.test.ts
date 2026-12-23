import { describe, expect, it } from "vitest";

import { colorNotes } from "./contrast";
import type { Layout, LayoutNode } from "./layout";
import { once } from "./nodes";
import { inRoom, roomNotes } from "./room";
import { spaced } from "./space";

describe("what a node is found to be", () => {
  it("is found once, whoever asks and however often", () => {
    const asked: LayoutNode[] = [];
    const deep = once((node): number => {
      asked.push(node);
      return 1 + Math.max(0, ...(node.children ?? []).map(deep));
    });
    const inner: LayoutNode = { element: "div", children: [{ part: "Body" }] };
    const outer: LayoutNode = { element: "div", children: [inner] };
    expect([deep(inner), deep(outer), deep(inner), deep(outer)]).toEqual([
      2, 3, 2, 3,
    ]);
    expect(asked).toHaveLength(3);
  });

  /*
   * Asked again of all that is under each node, a layout of 800 boxes, one in another,
   * took a server ten seconds (2026-12-23), and it is a few kilobytes to send.
   */
  it("is read as often for each of a deep layout's nodes as for a shallow one's", () => {
    /** How often a nest's nodes are looked into, for each there is. */
    const looks = (levels: number, ask: (layout: Layout) => unknown) => {
      let reads = 0;
      let children: LayoutNode[] = [{ part: "Body" }];
      for (let level = 0; level < levels; level += 1) {
        const held = [{ part: "Label" }, ...children];
        const box = {
          element: "div",
          props: { style: { background: "#fff", flex: 1 } },
        } as LayoutNode;
        Object.defineProperty(box, "children", {
          enumerable: true,
          get: () => {
            reads += 1;
            return held;
          },
        });
        children = [box];
      }
      ask({ parts: children });
      return reads / levels;
    };
    for (const [name, ask] of Object.entries({
      spaced,
      inRoom,
      roomNotes,
      colorNotes: (layout: Layout) => colorNotes(layout),
    }))
      expect(looks(200, ask), name).toBeLessThan(looks(50, ask) * 1.2);
  });
});
