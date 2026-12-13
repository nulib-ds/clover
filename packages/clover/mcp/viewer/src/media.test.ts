// @vitest-environment jsdom
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  type MediaOptions,
  type MediaThroughServer,
  type MediaTold,
  mediaThroughServer,
} from "./media";
import { type Asks, NotPassed, type Way } from "./through-server";

const MEDIA = "https://media.example.org";
const FILE = `${MEDIA}/works/abc/access.webm`;
const OTHER = `${MEDIA}/works/abc/second.webm`;
const POSTER = "https://images.example.org/iiif/3/abc/full/640,/0/default.jpg";

/** A file's bytes, as text a test can tell one part of from the next. */
const BYTES = "0123456789abcdefghijklmnopqrstuvwxyz";

const base64 = (text: string) => btoa(text);
const settle = () => new Promise((done) => setTimeout(done, 0));
const textOf = (blob: Blob) =>
  new Promise<string>((done) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result));
    reader.readAsText(blob);
  });

/**
 * A publisher's server, as the app's own passes its answers on: a part of the file
 * for a range, with how much the whole file holds, unless a test says it says neither.
 */
const serves = (
  file = BYTES,
  { type = "video/webm", total = true, ranges = true } = {},
) =>
  vi.fn<Asks>(async (_address, init) => {
    const range = init?.range;
    if (!range || !ranges) return { status: 200, type, blob: base64(file) };
    const [from, to] = range;
    if (from >= file.length) return { status: 416, type: "", blob: "" };
    return {
      status: 206,
      type,
      blob: base64(file.slice(from, to + 1)),
      from,
      ...(total && { of: file.length }),
    };
  });

/*
 * What a browser does with a media element, as Chromium, WebKit and Firefox each did
 * it on 2026-12-10: of an address the page's policy refuses, the browser says which
 * (`securitypolicyviolation`), then the element fails (`error`, code 4), and a listener
 * on the element in the capture phase hears before any other, whichever was added
 * first. jsdom loads nothing and gives an element no `error`, so a test says each.
 */
const errors = new WeakMap<HTMLMediaElement, { code: number }>();

describe("a Video or a Sound a media element loads itself", () => {
  let media: MediaThroughServer | null = null;
  let told: string[] = [];
  let made: Blob[] = [];
  let revoked: string[] = [];

  const follows = (
    asks: Asks,
    options: MediaOptions = {},
    can: () => boolean = () => true,
  ) => {
    media = mediaThroughServer(
      document,
      asks,
      can,
      ({ state, why, loaded, of, kind }: MediaTold) =>
        told.push(
          [state, why, `${loaded}/${of ?? "?"}`, kind]
            .filter(Boolean)
            .join(" "),
        ),
      { shows: async (way: Way) => way === "blob", part: 8, ...options },
    );
    return media;
  };

  /** A media element as Clover makes one: away from the page, then given its address. */
  const video = (src = FILE) => {
    const element = document.createElement("video");
    const heard: string[] = [];
    // Clover's own listeners, here added first: the page's are still heard before.
    element.addEventListener("error", () =>
      heard.push(`error ${element.error?.code ?? "none"}`),
    );
    element.addEventListener("loadedmetadata", () =>
      heard.push("loadedmetadata"),
    );
    element.src = src;
    return { element, heard };
  };

  const refusal = (blockedURI: string, directive = "media-src") =>
    document.dispatchEvent(
      Object.assign(new Event("securitypolicyviolation"), {
        blockedURI,
        effectiveDirective: directive,
        disposition: "enforce",
      }),
    );
  const fails = (element: HTMLMediaElement, code = 4) => {
    errors.set(element, { code });
    element.dispatchEvent(new Event("error"));
  };
  /** The page's policy refuses the element its address. */
  const refuses = (element: HTMLMediaElement) => {
    refusal(element.src);
    fails(element);
  };
  /** The element has read what it was given. */
  const loads = (element: HTMLMediaElement) => {
    errors.delete(element);
    element.dispatchEvent(new Event("loadedmetadata"));
  };
  /** Clover lets an element go, as its effect's cleanup does. */
  const letsGo = (element: HTMLMediaElement) => {
    element.removeAttribute("src");
    element.dispatchEvent(new Event("emptied"));
  };

  beforeAll(() => {
    Object.defineProperty(HTMLMediaElement.prototype, "error", {
      configurable: true,
      get(this: HTMLMediaElement) {
        return errors.get(this) ?? null;
      },
    });
  });
  afterAll(() => {
    Reflect.deleteProperty(HTMLMediaElement.prototype, "error");
  });
  beforeEach(() => {
    told = [];
    made = [];
    revoked = [];
    vi.stubGlobal(
      "URL",
      Object.assign(URL, {
        createObjectURL: (blob: Blob) =>
          `blob:https://app.test/${made.push(blob)}`,
        revokeObjectURL: (address: string) => void revoked.push(address),
      }),
    );
  });
  afterEach(() => {
    media?.stop();
    media = null;
    vi.unstubAllGlobals();
  });

  it("leaves to the page a file the page loads", () => {
    const asks = serves();
    follows(asks);
    const { element, heard } = video();
    loads(element);
    expect(heard).toEqual(["loadedmetadata"]);
    // And what fails after is Clover's to hear of, as it is.
    fails(element, 3);
    expect(heard).toEqual(["loadedmetadata", "error 3"]);
    expect(asks).not.toHaveBeenCalled();
    expect(told).toEqual([]);
  });

  it("reads a file the page's policy refused through the server, in parts, and gives the element the whole of it", async () => {
    const asks = serves();
    follows(asks);
    const { element, heard } = video();
    refuses(element);
    // Clover hears of no failure, and reads none on the element, while it is mended.
    expect(heard).toEqual([]);
    expect(element.error).toBeNull();
    await settle();
    expect(asks.mock.calls.map(([address]) => address)).toEqual(
      Array(5).fill(FILE),
    );
    expect(asks.mock.calls.map(([, init]) => init?.range)).toEqual([
      [0, 7],
      [8, 15],
      [16, 23],
      [24, 31],
      [32, 35],
    ]);
    // The element has the file in its address's place, whole and in order.
    expect(element.getAttribute("src")).toBe("blob:https://app.test/1");
    expect(made).toHaveLength(1);
    expect(made[0].type).toBe("video/webm");
    expect(await textOf(made[0])).toBe(BYTES);
    expect(heard).toEqual([]);
    loads(element);
    expect(heard).toEqual(["loadedmetadata"]);
    expect(told).toEqual([
      "reading 0/? video",
      "reading 8/36 video",
      "reading 16/36 video",
      "reading 24/36 video",
      "reading 32/36 video",
      "reading 36/36 video",
      "shown 36/36 video",
    ]);
    // Shown, the element says what is so again: a failure since is Clover's.
    fails(element, 3);
    expect(heard).toEqual(["loadedmetadata", "error 3"]);
  });

  it("says a Sound is one, by the type its file came with", async () => {
    follows(serves(BYTES, { type: "audio/mpeg; charset=binary" }));
    const { element } = video(`${MEDIA}/works/abc/access.mp3`);
    refuses(element);
    await settle();
    expect(made[0].type).toBe("audio/mpeg");
    loads(element);
    expect(told.at(-1)).toBe("shown 36/36 sound");
  });

  it("calls a file a media file where neither its name nor its type says more", async () => {
    follows(serves(BYTES, { type: "application/octet-stream" }));
    const { element } = video(`${MEDIA}/works/abc/access`);
    refuses(element);
    await settle();
    loads(element);
    expect(told[0]).toBe("reading 0/? media");
    expect(told.at(-1)).toBe("shown 36/36 media");
  });

  it("hears a refusal the browser names by its origin alone", async () => {
    follows(serves());
    const { element, heard } = video();
    refusal(MEDIA);
    fails(element);
    await settle();
    expect(element.getAttribute("src")).toBe("blob:https://app.test/1");
    expect(heard).toEqual([]);
  });

  it("lets Clover hear of a failure that is not the policy's, a moment after", async () => {
    const asks = serves();
    follows(asks, { grace: 5 });
    const { element, heard } = video();
    // A file that is not there fails the same way, with no word of the policy.
    fails(element);
    expect(heard).toEqual([]);
    await vi.waitFor(() => expect(heard).toEqual(["error 4"]));
    expect(asks).not.toHaveBeenCalled();
    expect(told).toEqual([]);
  });

  it("waits that moment for the browser to say its policy refused the address", async () => {
    follows(serves(), { grace: 5 });
    const { element, heard } = video();
    fails(element);
    refusal(FILE);
    await vi.waitFor(() =>
      expect(element.getAttribute("src")).toBe("blob:https://app.test/1"),
    );
    expect(heard).toEqual([]);
  });

  it("lets Clover hear at once of a failure that is no refusal", () => {
    const asks = serves();
    follows(asks);
    const { element, heard } = video();
    refusal(FILE);
    // The network, or what the file holds: nothing the server reads would mend.
    fails(element, 2);
    expect(heard).toEqual(["error 2"]);
    expect(asks).not.toHaveBeenCalled();
  });

  it("goes by a refusal only where the policy refuses, not where it reports", async () => {
    const asks = serves();
    follows(asks, { grace: 5 });
    const { element, heard } = video();
    document.dispatchEvent(
      Object.assign(new Event("securitypolicyviolation"), {
        blockedURI: FILE,
        effectiveDirective: "media-src",
        disposition: "report",
      }),
    );
    fails(element);
    await vi.waitFor(() => expect(heard).toEqual(["error 4"]));
    expect(asks).not.toHaveBeenCalled();
  });

  it("gives the file as a data: address where the frame plays that alone", async () => {
    follows(serves(), { shows: async (way) => way === "data" });
    const { element, heard } = video();
    refuses(element);
    await vi.waitFor(() =>
      expect(element.getAttribute("src")).toBe(
        `data:video/webm;base64,${base64(BYTES)}`,
      ),
    );
    expect(made).toEqual([]);
    loads(element);
    expect(heard).toEqual(["loadedmetadata"]);
  });

  it("finds once how the frame plays what the server reads, and again only where it found no way", async () => {
    const shows = vi.fn(async (way: Way) => way === "blob");
    follows(serves(), { shows });
    for (const address of [FILE, OTHER]) {
      const { element } = video(address);
      refuses(element);
      await settle();
      loads(element);
    }
    expect(shows.mock.calls).toEqual([["blob"]]);
  });

  it("reads on until a part comes short, where the file's server does not say how much it holds", async () => {
    const asks = serves(BYTES, { total: false });
    follows(asks);
    const { element } = video();
    refuses(element);
    await settle();
    expect(asks.mock.calls.map(([, init]) => init?.range)).toEqual([
      [0, 7],
      [8, 15],
      [16, 23],
      [24, 31],
      [32, 39],
    ]);
    expect(await textOf(made[0])).toBe(BYTES);
    loads(element);
    expect(told.at(-1)).toBe("shown 36/36 video");
  });

  it("stops where such a file ends on a part's last byte", async () => {
    const file = BYTES.slice(0, 16);
    const asks = serves(file, { total: false });
    follows(asks);
    const { element } = video();
    refuses(element);
    await settle();
    // The part past its end is not there, which is the file's end and no failure.
    expect(asks).toHaveBeenCalledTimes(3);
    expect(await textOf(made[0])).toBe(file);
  });

  it("takes the whole file where its server answers no range", async () => {
    const asks = serves(BYTES, { ranges: false });
    follows(asks);
    const { element } = video();
    refuses(element);
    await settle();
    expect(asks).toHaveBeenCalledOnce();
    expect(await textOf(made[0])).toBe(BYTES);
    expect(element.getAttribute("src")).toBe("blob:https://app.test/1");
  });

  it("reads no file larger than it reads for an element, and tells Clover", async () => {
    const asks = serves();
    follows(asks, { most: 20 });
    const { element, heard } = video();
    refuses(element);
    await settle();
    // Its first part said how much the file holds: no more is asked for.
    expect(asks).toHaveBeenCalledOnce();
    expect(made).toEqual([]);
    expect(element.getAttribute("src")).toBe(FILE);
    expect(heard).toEqual(["error 4"]);
    expect(told.at(-1)).toBe("failed size 8/? video");
  });

  it("reads no more of a file that names no size once it is larger than that", async () => {
    const asks = serves(BYTES, { total: false });
    follows(asks, { most: 16 });
    const { element, heard } = video();
    refuses(element);
    await settle();
    expect(asks).toHaveBeenCalledTimes(2);
    expect(heard).toEqual(["error 4"]);
    expect(told.at(-1)).toBe("failed size 16/? video");
  });

  it("holds a file given as a data: address to less", async () => {
    follows(serves(), {
      shows: async (way) => way === "data",
      mostAsData: 20,
    });
    const { element, heard } = video();
    refuses(element);
    await settle();
    expect(heard).toEqual(["error 4"]);
    expect(told.at(-1)).toBe("failed size 8/? video");
  });

  it("tells Clover where the server passed nothing on, and why", async () => {
    const asks = vi.fn<Asks>(async () => {
      throw new NotPassed("slow");
    });
    follows(asks);
    const { element, heard } = video();
    refuses(element);
    await settle();
    expect(heard).toEqual(["error 4"]);
    // Clover reads the failure on the element again.
    expect(element.error?.code).toBe(4);
    expect(told).toEqual(["reading 0/? video", "failed slow 0/? video"]);
  });

  it("tells Clover, with no reason of its own, where the file is not there", async () => {
    const asks = vi.fn<Asks>(async () => ({
      status: 404,
      type: "text/html",
      blob: base64("Not found"),
    }));
    follows(asks);
    const { element, heard } = video();
    refuses(element);
    await settle();
    expect(asks).toHaveBeenCalledOnce();
    expect(heard).toEqual(["error 4"]);
    expect(told.at(-1)).toBe("failed 9/? video");
  });

  it("gives nothing of a file whose parts are not the ones it asked for", async () => {
    const whole = serves();
    const asks = vi.fn<Asks>(async (address, init) => {
      const passed = await whole(address, init);
      // A part from the wrong place, and one that is short.
      return init?.range?.[0] === 16
        ? { ...passed, from: 8 }
        : init?.range?.[0] === 24
          ? { ...passed, blob: base64("y") }
          : passed;
    });
    follows(asks);
    const { element, heard } = video();
    refuses(element);
    await settle();
    expect(made).toEqual([]);
    expect(heard).toEqual(["error 4"]);
    expect(told.at(-1)).toMatch(/^failed \d+\/36 video$/);
  });

  it("says so where the frame plays nothing the server reads", async () => {
    const asks = serves();
    follows(asks, { shows: async () => false });
    const { element, heard } = video();
    refuses(element);
    await settle();
    expect(made).toEqual([]);
    expect(heard).toEqual(["error 4"]);
    expect(told.at(-1)).toBe("failed frame 0/? video");
  });

  it("tells Clover of a file the browser could not play as it was given", async () => {
    follows(serves());
    const { element, heard } = video();
    refuses(element);
    await settle();
    expect(element.getAttribute("src")).toBe("blob:https://app.test/1");
    fails(element);
    expect(heard).toEqual(["error 4"]);
    expect(told.at(-1)).toBe("failed format 36/36 video");
    expect(revoked).toEqual(["blob:https://app.test/1"]);
  });

  it("lets go of a read where Clover lets the element go", async () => {
    const signals: (AbortSignal | null | undefined)[] = [];
    let pass: () => void = () => undefined;
    const whole = serves();
    const asks = vi.fn<Asks>(async (address, init) => {
      signals.push(init?.signal);
      await new Promise<void>((go) => {
        pass = go;
      });
      return whole(address, init);
    });
    follows(asks);
    const { element, heard } = video();
    refuses(element);
    await settle();
    letsGo(element);
    expect(signals[0]?.aborted).toBe(true);
    expect(told).toEqual(["reading 0/? video", "left 0/? video"]);
    pass();
    await settle();
    // Nothing is given to an element Clover has done with, and Clover hears nothing.
    expect(made).toEqual([]);
    expect(element.hasAttribute("src")).toBe(false);
    expect(heard).toEqual([]);
    expect(asks).toHaveBeenCalledOnce();
  });

  it("gives the element nothing of an address Clover has moved it on from", async () => {
    let pass: () => void = () => undefined;
    const whole = serves();
    const asks = vi.fn<Asks>(async (address, init) => {
      if (address === FILE)
        await new Promise<void>((go) => {
          pass = go;
        });
      return whole(address, init);
    });
    follows(asks);
    const { element, heard } = video();
    refuses(element);
    await settle();
    // The next file of a sequence, say: the element is given another address.
    element.src = OTHER;
    expect(told).toEqual(["reading 0/? video", "left 0/? video"]);
    pass();
    await settle();
    expect(element.getAttribute("src")).toBe(OTHER);
    // The one it moved on to is followed in its turn.
    refuses(element);
    await settle();
    expect(element.getAttribute("src")).toBe("blob:https://app.test/1");
    expect(heard).toEqual([]);
  });

  it("lets go of what an element was given once Clover is done with it", async () => {
    follows(serves());
    const { element } = video();
    refuses(element);
    await settle();
    loads(element);
    letsGo(element);
    expect(revoked).toEqual(["blob:https://app.test/1"]);
    expect(told.at(-1)).toBe("left 36/36 video");
  });

  it("gives a file asked for again what it kept, with no word to the server", async () => {
    const asks = serves();
    follows(asks);
    const first = video();
    refuses(first.element);
    await settle();
    loads(first.element);
    letsGo(first.element);
    expect(asks).toHaveBeenCalledTimes(5);

    const again = video();
    refuses(again.element);
    await settle();
    expect(asks).toHaveBeenCalledTimes(5);
    expect(again.element.getAttribute("src")).toBe("blob:https://app.test/2");
    expect(made[1]).toBe(made[0]);
    expect(again.heard).toEqual([]);
  });

  it("leaves streaming media to its player, and an address off the web to the browser", () => {
    const asks = serves();
    follows(asks);
    for (const address of [
      `${MEDIA}/works/abc/stream.m3u8`,
      "blob:https://app.test/9",
      "data:video/webm;base64,AAAA",
    ]) {
      const { element, heard } = video(address);
      fails(element);
      expect(heard).toEqual(["error 4"]);
    }
    expect(asks).not.toHaveBeenCalled();
  });

  it("follows nothing where the server cannot be asked", async () => {
    const asks = serves();
    let can = false;
    follows(asks, {}, () => can);
    const { element, heard } = video();
    refuses(element);
    expect(heard).toEqual(["error 4"]);
    // Nor a file it followed, once the server can no longer be asked.
    can = true;
    const next = video(OTHER);
    can = false;
    refuses(next.element);
    expect(next.heard).toEqual(["error 4"]);
    await settle();
    expect(asks).not.toHaveBeenCalled();
  });

  it("owns a refusal of a file it follows, whole or by its origin alone", () => {
    const { owns } = follows(serves());
    expect(owns(FILE)).toBe(false);
    const { element } = video(`${FILE}#t=10`);
    expect(owns(FILE)).toBe(true);
    expect(owns(MEDIA)).toBe(true);
    expect(owns(OTHER)).toBe(false);
    expect(owns("https://other.example.org")).toBe(false);
    expect(owns("blob")).toBe(false);
    // One the page loaded itself is none of the server's.
    loads(element);
    expect(owns(FILE)).toBe(false);
  });

  it("reads a poster the policy refused, and gives the video what came", async () => {
    const asks = vi.fn<Asks>(async () => ({
      status: 200,
      type: "image/jpeg; charset=binary",
      blob: "/9j/4AAQ",
    }));
    follows(asks);
    const element = document.createElement("video");
    element.poster = POSTER;
    // A picture of the page's own is none of a video's.
    refusal("https://images.example.org/other.jpg", "img-src");
    expect(asks).not.toHaveBeenCalled();
    refusal(POSTER, "img-src");
    refusal(POSTER, "img-src");
    expect(asks).toHaveBeenCalledOnce();
    expect(asks).toHaveBeenCalledWith(POSTER);
    await settle();
    expect(element.getAttribute("poster")).toBe(
      "data:image/jpeg;base64,/9j/4AAQ",
    );
  });

  it("gives a video no poster Clover has moved it on from, and none that did not come", async () => {
    let pass: () => void = () => undefined;
    const asks = vi.fn<Asks>(async (address) => {
      if (address === POSTER)
        await new Promise<void>((go) => {
          pass = go;
        });
      return address === POSTER
        ? { status: 200, type: "image/jpeg", blob: "/9j/4AAQ" }
        : { status: 404, type: "text/html", blob: base64("Not found") };
    });
    follows(asks);
    const element = document.createElement("video");
    element.poster = POSTER;
    refusal("https://images.example.org", "img-src");
    const next = `${POSTER}?2`;
    element.poster = next;
    pass();
    await settle();
    expect(element.getAttribute("poster")).toBe(next);
    refusal(next, "img-src");
    await settle();
    expect(element.getAttribute("poster")).toBe(next);
    expect(asks).toHaveBeenCalledTimes(2);
  });

  it("gives the elements their own setters back when stopped, and lets go of what it read", async () => {
    const before = Object.getOwnPropertyDescriptor(
      HTMLMediaElement.prototype,
      "src",
    );
    const poster = Object.getOwnPropertyDescriptor(
      HTMLVideoElement.prototype,
      "poster",
    );
    const asks = serves();
    const { stop } = follows(asks);
    expect(
      Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "src")?.set,
    ).not.toBe(before?.set);
    const shown = video();
    refuses(shown.element);
    await settle();
    loads(shown.element);
    stop();
    expect(revoked).toEqual(["blob:https://app.test/1"]);
    expect(
      Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "src"),
    ).toEqual(before);
    expect(
      Object.getOwnPropertyDescriptor(HTMLVideoElement.prototype, "poster"),
    ).toEqual(poster);
    const { element, heard } = video(OTHER);
    refuses(element);
    expect(heard).toEqual(["error 4"]);
    expect(asks).toHaveBeenCalledTimes(5);
  });

  it("is one for a page: a second lets the first go", () => {
    const before = Object.getOwnPropertyDescriptor(
      HTMLMediaElement.prototype,
      "src",
    );
    const first = follows(serves());
    const second = follows(serves());
    second.stop();
    first.stop();
    expect(
      Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "src"),
    ).toEqual(before);
  });
});
