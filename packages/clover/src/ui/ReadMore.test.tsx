import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import React from "react";

import { ReadMore } from "./ReadMore";
import { Summary } from "../components/Primitives/Primitives";
import { initCloverI18n } from "../i18n";

/* jsdom lays nothing out: each element is as tall as these say. */
function heights(scroll: number, client: number) {
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(
    scroll,
  );
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(
    client,
  );
}

/** Text that comes, changes and goes on its own, as a part's does with its resource. */
let say: (text: string | null) => void;
function Later({ first = null }: { first?: string | null }) {
  const [text, setText] = React.useState(first);
  say = (next) => act(() => setText(next));
  return text === null ? null : <p>{text}</p>;
}

beforeEach(() => initCloverI18n({ lng: "en" }));
afterEach(() => vi.restoreAllMocks());

describe("ReadMore", () => {
  it("offers the rest of text cut short, and cuts it again", () => {
    heights(200, 100);
    render(
      <ReadMore>
        <p>A long note</p>
      </ReadMore>,
    );
    const text = screen.getByText("A long note");
    const more = screen.getByRole("button", { name: "Read more" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    expect(more).toHaveAttribute("aria-controls", text.id);
    expect(text).toHaveAttribute("data-read-more", "");

    fireEvent.click(more);
    expect(text).toHaveAttribute("data-read-more", "open");
    const less = screen.getByRole("button", { name: "Read less" });
    expect(less).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(less);
    expect(screen.getByRole("button", { name: "Read more" })).toBeVisible();
  });

  it("marks its words, on their own, where the page's language is not Clover's", async () => {
    heights(200, 100);
    document.documentElement.lang = "fr";
    render(<Summary value={{ fr: ["Une longue note"] }} />);
    const more = screen.getByRole("button", { name: "Read more" });
    await waitFor(() => expect(more).toHaveAttribute("lang", "en"));
    expect(screen.getByText("Une longue note")).toHaveAttribute("lang", "fr");
  });

  it("offers nothing for text that fits", () => {
    heights(100, 100);
    render(
      <ReadMore>
        <p>A short note</p>
      </ReadMore>,
    );
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("offers the rest of text that comes later, as a Label does with its Manifest", async () => {
    heights(200, 100);
    render(
      <ReadMore>
        <Later />
      </ReadMore>,
    );
    expect(screen.queryByRole("button")).toBeNull();
    say("A long note");
    const more = await screen.findByRole("button", { name: "Read more" });
    fireEvent.click(more);
    // Marked though it takes neither a ref nor the props a ReadMore would give it.
    const text = screen.getByText("A long note");
    expect(text).toHaveAttribute("data-read-more", "open");
    expect(more).toHaveAttribute("aria-controls", text.id);
  });

  it("measures again when its text changes and its box does not", async () => {
    heights(100, 100);
    render(
      <ReadMore>
        <Later first="As many lines as fit" />
      </ReadMore>,
    );
    expect(screen.queryByRole("button")).toBeNull();
    heights(150, 100);
    say("As many lines as fit, and one more");
    expect(
      await screen.findByRole("button", { name: "Read more" }),
    ).toBeVisible();
  });

  it("puts its button away with its text, and cuts the next one short", async () => {
    heights(200, 100);
    render(
      <ReadMore>
        <Later first="A long note" />
      </ReadMore>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Read more" }));
    say(null);
    await waitFor(() => expect(screen.queryByRole("button")).toBeNull());
    say("Another");
    expect(
      await screen.findByRole("button", { name: "Read more" }),
    ).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("Another")).toHaveAttribute("data-read-more", "");
  });

  it("leaves the page its own ref and id on the text", () => {
    heights(200, 100);
    const ref = React.createRef<HTMLParagraphElement>();
    render(
      <ReadMore>
        <p ref={ref} id="note">
          A long note
        </p>
      </ReadMore>,
    );
    expect(ref.current).toBe(screen.getByText("A long note"));
    expect(ref.current).toHaveAttribute("id", "note");
    expect(screen.getByRole("button")).toHaveAttribute("aria-controls", "note");
  });

  // jsdom lays nothing out: `e2e/specs/read-more.spec.ts` opens each kind of cut.
  it("lifts whatever cuts its text while it is open, its own style too", () => {
    const css = readFileSync(resolve(__dirname, "ReadMore.css"), "utf8");
    const [, lifted] =
      /\.clover-read-more > \[data-read-more="open"\] \{([^}]*)\}/.exec(css)!;
    expect(lifted.match(/[\w-]+: [^;]+(?=;)/g)?.sort()).toEqual([
      "-webkit-line-clamp: none !important",
      "height: auto !important",
      "max-height: none !important",
    ]);
  });

  it("measures again when the page's styles change, as text spacing does", async () => {
    heights(100, 100);
    render(
      <ReadMore>
        <p>A note that fits, until spaced out</p>
      </ReadMore>,
    );
    expect(screen.queryByRole("button")).toBeNull();
    // The box keeps its height; only the text inside it grows.
    heights(150, 100);
    const style = document.createElement("style");
    style.textContent = "* { line-height: 1.5 !important; }";
    document.head.append(style);
    expect(
      await screen.findByRole("button", { name: "Read more" }),
    ).toBeVisible();
    style.remove();
  });
});

describe("Summary", () => {
  it("is cut short with Read more, and renders nothing without a summary", () => {
    heights(200, 100);
    const { container, rerender } = render(
      <Summary value={{ en: ["A summary that runs on"] }} />,
    );
    expect(screen.getByText("A summary that runs on")).toHaveClass(
      "clover-summary",
    );
    expect(screen.getByRole("button", { name: "Read more" })).toBeVisible();

    rerender(<Summary value={{ en: [""] }} />);
    expect(container).toBeEmptyDOMElement();
  });
});
