import type { Layer, Run } from "./layer";
import { placeLinks, type PdfLink } from "./links";
import { tableOf } from "./tables";
import type { Making, Tag } from "./tags";

/*
 * What a PDF made to do it asks of the web page's own thread, which its words are made on: the
 * viewer, and the page around it, answer nothing meanwhile. Elements here do nothing, so what is
 * counted, or timed far from any limit, is Clover's own work.
 */
const element = () =>
  ({
    style: {},
    dataset: {},
    append() {},
    after() {},
    before() {},
    setAttribute() {},
    closest: () => null,
  }) as unknown as HTMLElement;

describe("a table made to take long", () => {
  const cell = (more: Partial<Tag>): Tag => ({
    role: "TD",
    children: [{ type: "content", id: "one" }],
    ...more,
  });
  const make = (rows: Tag[][]) => {
    const named: string[][] = [];
    const making: Making = {
      all: () => [],
      wrap: () =>
        Object.assign(element(), {
          setAttribute: (name: string, value: string) =>
            name === "aria-describedby" && named.push(value.split(" ")),
        }),
      caption: () => ({ nodes: [] }),
      said: () => "",
      languageIn: () => undefined,
      note: element,
      newId: () => "id",
    };
    const children = rows.map((cells) => ({ role: "TR", children: cells }));
    tableOf({ role: "Table", children }, { depth: 0 }, making);
    return named;
  };

  it("has no more columns than a table can, whatever its cells say in all", () => {
    const wide = { role: "TH", colSpan: 1000, rowSpan: 1e9 };
    const started = performance.now();
    make([
      Array.from({ length: 1000 }, () => cell(wide)),
      ...Array.from({ length: 3000 }, () => [cell({ rowSpan: 1e9 })]),
    ]);
    // Hundredths of a second, where each row went past a million columns: half a minute.
    expect(performance.now() - started).toBeLessThan(2000);
  });

  it("names a few headers for each cell, whichever name each other", () => {
    const ids = Array.from({ length: 200 }, (_, n) => `h${n}`);
    const named = make(
      ids.map((structId) => [cell({ role: "TH", structId, headers: ids })]),
    );
    expect(named).toHaveLength(200);
    for (const one of named) expect(one.length).toBeLessThanOrEqual(20);
  });
});

describe("a page made to have more links than any", () => {
  /** Places 400 links, each `off` from its words, with what is done as a run's place is asked for. */
  const place = (
    off: number,
    onAsked: () => void,
    signal = new AbortController().signal,
  ) => {
    const runs = Array.from({ length: 400 }, (_, n): Run => {
      const [from, to] = [40, 60].map((x): [number, number] => [x, n * 10]);
      return {
        element: element(),
        text: "word",
        size: 8,
        get from() {
          onAsked();
          return from;
        },
        to,
      };
    });
    const links = runs.map((_, n): PdfLink => {
      const [left, right] = [41 + off, 59 + off];
      const boxes = [{ left, right, top: n * 10 - 2, bottom: n * 10 + 2 }];
      return { id: "", boxes, to: "", place: "", covers: "", says: "" };
    });
    const made = vi.fn(() => element() as HTMLAnchorElement);
    const layer = { element: element(), runs } as Layer;
    return { made, done: placeLinks(layer, links, made, signal) };
  };

  it("looks closely at the words near each alone", async () => {
    // On them, beside them, and far from any.
    for (const off of [0, 30, 4000]) {
      const onAsked = vi.fn();
      await place(off, onAsked).done;
      expect(onAsked.mock.calls.length).toBeLessThan(400 * 20);
    }
  });

  it("gives the web page its thread back meanwhile, and stops where the PDF goes", async () => {
    // Each time it is asked, a tenth of a second more has gone by.
    let now = 0;
    const clock = vi
      .spyOn(performance, "now")
      .mockImplementation(() => (now += 100));
    const order: string[] = [];
    const soon = () => setTimeout(() => order.push("the page's own"));
    soon();
    await place(0, () => {}).done.then(() => order.push("placed"));
    expect(order).toEqual(["the page's own", "placed"]);

    const gone = new AbortController();
    const { made, done } = place(0, () => {}, gone.signal);
    gone.abort();
    await expect(done).rejects.toMatchObject({ name: "AbortError" });
    expect(made).not.toHaveBeenCalled();
    clock.mockRestore();
  });
});
