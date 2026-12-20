import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import React from "react";

import { initCloverI18n } from "../../i18n";
import * as Clover from "../../index";
import { tablesFor } from "./blend";
import { READ_WAIT, loadBlend } from "./loadBlend";

const library = {
  id: "https://example.org/about",
  type: "Agent",
  label: { fr: ["Bibliothèque d'exemple"] },
  homepage: [
    {
      id: "https://example.org/",
      type: "Text",
      label: { en: ["Example Library's homepage"] },
      format: "text/html",
    },
  ],
  logo: [
    {
      id: "https://example.org/logo.png",
      type: "Image",
      format: "image/png",
      width: 240,
      height: 60,
    },
  ],
};

const unnamed = {
  id: "https://example.org/press",
  type: "Agent",
  homepage: [
    {
      id: "https://example.org/press/",
      type: "Text",
      label: { en: ["The press"] },
    },
  ],
  logo: [{ id: "https://example.org/press.png", type: "Image" }],
};

const manifest = {
  "@context": "http://iiif.io/api/presentation/3/context.json",
  id: "https://example.org/manifest",
  type: "Manifest",
  label: { en: ["A letter"] },
  provider: [library],
  items: [
    {
      id: "https://example.org/canvas/1",
      type: "Canvas",
      width: 100,
      height: 100,
      items: [],
    },
  ],
};

beforeEach(() => initCloverI18n({ lng: "en" }));

describe("Provider", () => {
  it("lists each provider: its logo and its name, linked to its homepage", () => {
    render(<Clover.Provider value={[library]} />);
    const link = screen.getByRole("link", { name: "Bibliothèque d'exemple" });
    expect(link).toHaveAttribute("href", "https://example.org/");
    // Its name is written beside it, so the logo is drawn only.
    const logo = within(link).getByRole("presentation");
    expect(logo).toHaveAttribute("src", "https://example.org/logo.png");
    expect(logo).toHaveAttribute("alt", "");
    expect(within(link).getByText("Bibliothèque d'exemple")).toHaveAttribute(
      "lang",
      "fr",
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("shows a provider unlinked, but by its first homepage Clover follows", () => {
    const script = "javascript:alert(document.domain)";
    const { container } = render(
      <Clover.Provider
        value={[
          {
            ...library,
            homepage: [{ ...library.homepage[0], id: script }],
          },
          {
            ...unnamed,
            homepage: [{ id: script, type: "Text" }, ...unnamed.homepage],
          },
        ]}
      />,
    );
    const [first, second] = screen.getAllByRole("listitem");
    expect(within(first).queryByRole("link")).toBeNull();
    expect(within(first).getByText("Bibliothèque d'exemple")).toBeVisible();
    expect(first.querySelector(".clover-provider-content img")).toHaveAttribute(
      "src",
      "https://example.org/logo.png",
    );
    expect(within(second).getByRole("link")).toHaveAttribute(
      "href",
      "https://example.org/press/",
    );
    expect(container.querySelector(`[href^="javascript"]`)).toBeNull();
  });

  it("names a provider with no name of its own by its homepage", () => {
    render(<Clover.Provider value={unnamed} />);
    expect(screen.getByRole("link", { name: "The press" })).toHaveAttribute(
      "href",
      "https://example.org/press/",
    );
  });

  it("draws what it holds once for each provider: a logo alone, named", () => {
    render(
      <Clover.Provider value={[library, unnamed]}>
        <Clover.Logo />
      </Clover.Provider>,
    );
    const links = screen.getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "https://example.org/",
      "https://example.org/press/",
    ]);
    expect(
      screen.getByRole("img", { name: "Bibliothèque d'exemple" }),
    ).toHaveAttribute("lang", "fr");
    expect(screen.getByRole("img", { name: "The press" })).toBeInTheDocument();
    expect(screen.queryByText("Bibliothèque d'exemple")).toBeNull();
  });

  it("has Label and the link parts read the provider inside it", () => {
    render(
      <Clover.Provider value={library} link={false}>
        <Clover.Label />
        <Clover.Homepage />
      </Clover.Provider>,
    );
    expect(screen.getByText("Bibliothèque d'exemple")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Example Library's homepage" }),
    ).toHaveAttribute("href", "https://example.org/");
  });

  it("reads the Root's Manifest, and shows in About", async () => {
    render(
      <Clover.Root iiifContent={manifest}>
        <Clover.Panel />
      </Clover.Root>,
    );
    const panel = await screen.findByRole("tabpanel", { name: "About" });
    expect(
      await within(panel).findByRole("heading", { name: "Provider" }),
    ).toBeInTheDocument();
    expect(
      within(panel).getByRole("link", { name: "Bibliothèque d'exemple" }),
    ).toHaveAttribute("href", "https://example.org/");
  });

  it("drops a provider whose logo it drew alone once that logo fails to load", () => {
    const { container } = render(
      <Clover.Provider value={[library, unnamed]}>
        <Clover.Logo />
      </Clover.Provider>,
    );
    fireEvent.error(screen.getByRole("img", { name: "The press" }));
    // No broken picture, and no empty link left behind, a tab stop with no name.
    expect(screen.queryByRole("img", { name: "The press" })).toBeNull();
    expect(
      screen.getAllByRole("link").map((link) => link.getAttribute("href")),
    ).toEqual(["https://example.org/"]);
    fireEvent.error(
      screen.getByRole("img", { name: "Bibliothèque d'exemple" }),
    );
    // No provider left: an empty list, which its stylesheet hides.
    expect(container.querySelector(".clover-provider")).toBeEmptyDOMElement();
  });

  it("keeps a provider's name, linked, when the logo beside it fails to load", () => {
    render(<Clover.Provider value={[library]} />);
    const link = screen.getByRole("link", { name: "Bibliothèque d'exemple" });
    fireEvent.error(within(link).getByRole("presentation"));
    expect(within(link).queryByRole("presentation")).toBeNull();
    expect(
      screen.getByRole("link", { name: "Bibliothèque d'exemple" }),
    ).toHaveAttribute("href", "https://example.org/");
  });

  it("renders nothing without a provider", () => {
    const { container } = render(<Clover.Provider value={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("Logo", () => {
  it("shows each provider's first logo, named by the provider", () => {
    render(<Clover.Logo value={[library, unnamed]} />);
    const logos = screen.getAllByRole("img");
    expect(logos.map((logo) => logo.getAttribute("alt"))).toEqual([
      "Bibliothèque d'exemple",
      "The press",
    ]);
    expect(logos[0]).toHaveAttribute("width", "240");
    expect(logos[0]).toHaveAttribute("height", "60");
  });

  it("names a bare image by Clover's word, unless given its own", () => {
    const { rerender } = render(
      <Clover.Logo value={{ id: "https://example.org/mark.svg" }} />,
    );
    expect(screen.getByRole("img", { name: "Logo" })).toBeInTheDocument();
    rerender(
      <Clover.Logo value={{ id: "https://example.org/mark.svg" }} alt="Mark" />,
    );
    expect(screen.getByRole("img", { name: "Mark" })).not.toHaveAttribute(
      "lang",
    );
  });

  it("draws nothing for a logo that fails to load, and still calls onError", () => {
    const onError = vi.fn();
    render(<Clover.Logo value={[library, unnamed]} onError={onError} />);
    fireEvent.error(screen.getByRole("img", { name: "The press" }));
    expect(
      screen.getAllByRole("img").map((logo) => logo.getAttribute("alt")),
    ).toEqual(["Bibliothèque d'exemple"]);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  /** A page drawn on the server, then hydrated: its markup, then the same tree over it. */
  const hydrated = (ui: React.ReactElement) => {
    const drawn = render(ui);
    const markup = drawn.container.innerHTML;
    drawn.unmount();
    const container = document.body.appendChild(document.createElement("div"));
    container.innerHTML = markup;
    return render(ui, { container, hydrate: true });
  };

  it("draws nothing for a logo that failed before it could listen", async () => {
    // A page drawn on the server: the picture is done, with no size, and will not decode.
    const done = vi
      .spyOn(HTMLImageElement.prototype, "complete", "get")
      .mockReturnValue(true);
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = () =>
      Promise.reject(new Error("The source image cannot be decoded."));
    try {
      hydrated(<Clover.Logo value={library} />);
      await waitFor(() => expect(screen.queryByRole("img")).toBeNull());
    } finally {
      done.mockRestore();
      HTMLImageElement.prototype.decode = decode;
    }
  });

  it("keeps a logo with no size of its own that decodes", async () => {
    const done = vi
      .spyOn(HTMLImageElement.prototype, "complete", "get")
      .mockReturnValue(true);
    const decode = HTMLImageElement.prototype.decode;
    const decoded = Promise.resolve();
    HTMLImageElement.prototype.decode = () => decoded;
    try {
      hydrated(<Clover.Logo value={{ id: "https://example.org/mark.svg" }} />);
      await decoded;
      expect(screen.getByRole("img", { name: "Logo" })).toBeInTheDocument();
    } finally {
      done.mockRestore();
      HTMLImageElement.prototype.decode = decode;
    }
  });

  it("keeps a logo drawn in the page until it says it failed, for a frame to load it another way", async () => {
    // Refused at once, as WebKit refuses a picture the page's policy blocks.
    const done = vi
      .spyOn(HTMLImageElement.prototype, "complete", "get")
      .mockReturnValue(true);
    const decode = vi
      .spyOn(HTMLImageElement.prototype, "decode")
      .mockRejectedValue(new Error("The source image cannot be decoded."));
    try {
      render(<Clover.Logo value={library} />);
      await act(async () => {});
      expect(decode).not.toHaveBeenCalled();
      const image = screen.getByRole("img", { name: "Bibliothèque d'exemple" });
      fireEvent.error(image);
      expect(screen.queryByRole("img")).toBeNull();
    } finally {
      done.mockRestore();
      decode.mockRestore();
    }
  });

  it("reads the Root's providers", async () => {
    render(
      <Clover.Root iiifContent={manifest}>
        <Clover.Logo />
      </Clover.Root>,
    );
    expect(
      await screen.findByRole("img", { name: "Bibliothèque d'exemple" }),
    ).toHaveAttribute("src", "https://example.org/logo.png");
  });
});

describe("Logo's blend", () => {
  // Its code, which a page loads with the first logo to blend (`loadBlend.ts`).
  beforeAll(() => loadBlend());
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  /** Pixels of a white box with black ink in it, or refused where an `img` is tainted. */
  function stubCanvas(tainted = false) {
    let source: unknown;
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
      function (this: HTMLCanvasElement) {
        const { width, height } = this;
        return {
          drawImage: (drawn: unknown) => (source = drawn),
          getImageData: () => {
            if (tainted && source instanceof HTMLImageElement)
              throw new DOMException("The canvas is tainted.", "SecurityError");
            const data = new Uint8ClampedArray(width * height * 4).fill(255);
            data.fill(
              0,
              (width * height * 4) / 2,
              (width * height * 4) / 2 + 4,
            );
            data[(width * height * 4) / 2 + 3] = 255;
            return { data, width, height };
          },
        } as unknown as RenderingContext;
      },
    );
  }

  /** A logo's picture as it loads, 240 by 60. */
  function load(image: HTMLElement) {
    Object.defineProperties(image, {
      complete: { value: true },
      naturalWidth: { value: 240 },
      naturalHeight: { value: 60 },
    });
    fireEvent.load(image);
  }

  const blended = (image: HTMLElement) =>
    image.style.getPropertyValue("--clover-logo-blend");

  it("gives each logo a filter of its own, out of the accessibility tree", () => {
    stubCanvas();
    const { container } = render(<Clover.Logo value={[library, unnamed]} />);
    const boxes = [...container.querySelectorAll("svg.clover-logo-blend")];
    expect(boxes).toHaveLength(2);
    expect(boxes[0]).toHaveAttribute("aria-hidden", "true");
    screen.getAllByRole("img").forEach(load);
    const ids = boxes.map((svg) => svg.querySelector("filter")!.id);
    expect(new Set(ids).size).toBe(2);
    expect(screen.getAllByRole("img")).toHaveLength(2);
  });

  it("loads its code with the first logo to blend, the logo out of sight until it has", async () => {
    // A page that has loaded none of it yet.
    vi.resetModules();
    const { Logo } = await import("./Provider");
    stubCanvas();
    const { container } = render(<Logo value={library} />);
    const image = screen.getByRole("img");
    load(image);
    expect(image).toHaveAttribute("data-blend", "reading");
    await waitFor(() => expect(blended(image)).not.toBe(""));
    expect(container.querySelector("filter")).not.toBeNull();
    expect(image).not.toHaveAttribute("data-blend");
  });

  it("draws a logo through its filter once it has read what it is printed on", () => {
    stubCanvas();
    const { container } = render(<Clover.Logo value={library} />);
    const image = screen.getByRole("img", { name: "Bibliothèque d'exemple" });
    // Nothing until it is read: a filter not there yet would hide it in Firefox.
    expect(blended(image)).toBe("");
    expect(container.querySelector("filter")).toBeNull();
    load(image);
    const id = container.querySelector("filter")!.id;
    expect(blended(image)).toBe(`url("#${id}")`);
    const tables = [...container.querySelectorAll("feFuncR, feFuncG, feFuncB")];
    expect(tables.map((table) => table.getAttribute("tableValues"))).toEqual(
      tablesFor([255, 255, 255]),
    );
    expect(image).not.toHaveAttribute("data-blend");
  });

  it("shows each logo as published with blend={false}, and again when turned off", () => {
    stubCanvas();
    const { container, rerender } = render(<Clover.Logo value={library} />);
    const image = screen.getByRole("img");
    load(image);
    expect(blended(image)).not.toBe("");
    rerender(<Clover.Logo value={library} blend={false} />);
    expect(blended(image)).toBe("");
    expect(container.querySelector("svg")).toBeNull();
    // Turned on again, read again.
    rerender(<Clover.Logo value={library} />);
    expect(blended(image)).toBe(
      `url("#${container.querySelector("filter")!.id}")`,
    );
  });

  it("reads another site's logo from a copy, through the Root's fetch, out of sight meanwhile", async () => {
    stubCanvas(true);
    const bitmap = { width: 240, height: 60, close: vi.fn() };
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue(bitmap));
    let answer: (response: Response) => void = () => {};
    const fetch = vi.fn(
      () => new Promise<Response>((resolve) => (answer = resolve)),
    );
    render(
      <Clover.Root iiifContent={manifest} request={{ fetch }}>
        <Clover.Logo />
      </Clover.Root>,
    );
    const image = await screen.findByRole("img", {
      name: "Bibliothèque d'exemple",
    });
    load(image);
    expect(image).toHaveAttribute("data-blend", "reading");
    // Out of sight, it keeps its name.
    expect(screen.getByRole("img")).toBe(image);
    expect(fetch).toHaveBeenCalledWith(
      "https://example.org/logo.png",
      expect.anything(),
    );
    await act(async () => answer(new Response(new Blob(["png"]))));
    await waitFor(() => expect(blended(image)).not.toBe(""));
    expect(image).not.toHaveAttribute("data-blend");
  });

  it("shows a logo it cannot read as published, never out of sight for long", async () => {
    stubCanvas(true);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    // A copy that never answers, and then one refused.
    let refuse = () => {};
    class Copy {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      crossOrigin: string | null = null;
      set src(_: string) {
        refuse = () => this.onerror?.();
      }
    }
    vi.stubGlobal("Image", Copy);
    render(<Clover.Logo value={library} />);
    const image = screen.getByRole("img");
    load(image);
    expect(image).toHaveAttribute("data-blend", "reading");
    act(() => vi.advanceTimersByTime(READ_WAIT));
    expect(image).not.toHaveAttribute("data-blend");
    await act(async () => refuse());
    expect(blended(image)).toBe("");
  });

  it("keeps a provider's link named by its logo", () => {
    render(
      <Clover.Provider value={[unnamed]}>
        <Clover.Logo />
      </Clover.Provider>,
    );
    expect(
      screen.getByRole("link", { name: "The press" }).querySelector("svg"),
    ).toHaveClass("clover-logo-blend");
  });
});
