/*
 * A `Video` or a `Sound` by its file, read through the app's own server.
 *
 * Clover makes its media element away from the page and gives it the file's address
 * (`src`), and the browser loads it: no `fetch` of Clover's covers it. Where the page's
 * policy refuses the address, the element fails, and Clover's notice that it could not
 * be loaded is a live region, read out as it comes. So the page steps in at the
 * element, as the address is given, and keeps Clover from hearing of a failure it is
 * mending. The browser says which address its policy refused
 * (`securitypolicyviolation`) just before the element fails, in Chromium, WebKit and
 * Firefox alike (tried on 2026-12-10): such a file is read through the server, a part
 * at a time, and given to the element whole, as a `blob:` address, or a `data:` one
 * where the policy takes that alone. Anything else that fails, a file that is not
 * there, one the browser cannot play, is Clover's to hear of as it was.
 */
import {
  type Asks,
  bytesOf,
  named,
  NotPassed,
  type NotPassedWhy,
  originOf,
  type Passed,
  type Way,
} from "./through-server";

/** A file is asked of the server this much at a time. */
export const MEDIA_PART = 4 * 1024 * 1024;

/** Parts asked for at once, which leaves the server room for what else the page asks. */
const PARTS_AT_ONCE = 3;

/** The largest file read for a media element, given to it as a `blob:` address. */
export const MOST_MEDIA = 256 * 1024 * 1024;

/** And as a `data:` address, where the page's policy takes that alone. */
export const MOST_MEDIA_AS_DATA = 16 * 1024 * 1024;

/**
 * How long an element's failure is kept from Clover where the browser has not yet said
 * its policy refused the address. It said so first wherever this was tried: the wait is
 * for a browser that says so a moment after.
 */
export const POLICY_GRACE = 60;

/** How long a browser is given to show the silence it is tried with. */
const TRY_WAIT = 2_000;

/** The most refusals kept of those the browser named. */
const MOST_BLOCKED = 500;

/**
 * Streaming media by its address, HLS (`m3u8`) or MPEG-DASH (`mpd`): its player asks for
 * it, never the element.
 */
const STREAM = /\.(m3u8|mpd)$/i;

/** A media element's error where the browser will not load its address at all. */
const SRC_NOT_SUPPORTED = 4;

/** What a file is, by its type: IIIF's `Video` or `Sound`, else a media file. */
export type MediaKind = "video" | "sound" | "media";

/**
 * Why a file was not given to its element: the server's reason, or that the file is
 * larger than is read for an element (`size`), that the host's frame plays nothing the
 * server reads (`frame`), or that the browser could not play what came (`format`).
 */
export type MediaWhy = NotPassedWhy | "size" | "frame" | "format";

/** What the page is told of a file read for a media element. */
export interface MediaTold {
  element: HTMLMediaElement;
  /** The origin of the address Clover gave the element. */
  origin: string;
  /**
   * `reading`, as each part comes; `shown`, once the element has it; `failed`, with why
   * where the page is to say so; `left`, once the element has moved on, from a file
   * still being read or from one it was given.
   */
  state: "reading" | "shown" | "failed" | "left";
  kind: MediaKind;
  /** Bytes read so far, and the whole file's, where its server said. */
  loaded: number;
  of?: number;
  why?: MediaWhy;
}

export interface MediaOptions {
  /** Whether a media element of the page's plays a `blob:` or a `data:` address. */
  shows?: (way: Way) => Promise<boolean>;
  part?: number;
  most?: number;
  mostAsData?: number;
  grace?: number;
}

export interface MediaThroughServer {
  /**
   * Whether an address the page's policy refused a media element is one this reads
   * through the server in its place, so the refusal may yet come to nothing.
   */
  owns(blocked: string): boolean;
  stop(): void;
}

/** A media element, followed from the address Clover gave it. */
interface Following {
  /** The address as Clover gave it, and as the browser reads it. */
  raw: string;
  address: string;
  origin: string;
  /**
   * `web`: the browser is loading it. `held`: it failed, and the browser may yet say
   * its policy refused it. `reading`: the server is asked. `given`: the element has
   * what the server read. `shown`: and shows it.
   */
  phase: "web" | "held" | "reading" | "given" | "shown";
  kind: MediaKind;
  loaded: number;
  of?: number;
  /** What the element was given in the address's place, and how. */
  put?: string;
  way?: Way;
  reading?: AbortController;
}

/** Why a file read for an element is not given to it: `answer`, with nothing to say. */
class NotRead extends Error {
  constructor(readonly why: "size" | "frame" | "format" | "answer") {
    super(`A file was not read for a media element (${why}).`);
    this.name = "NotRead";
  }
}

/** Marks the prototype a page's media elements share, with the way to let go of it. */
const FOLLOWED = Symbol.for("clover-mcp.media");
type Marked = { [FOLLOWED]?: () => void };

/** What a file is by its type, else as it was taken to be. */
const kindOf = (type: string, taken: MediaKind = "media"): MediaKind =>
  /^video\//i.test(type) ? "video" : /^audio\//i.test(type) ? "sound" : taken;

const SOUND_NAME = /\.(aac|flac|m4a|mp3|oga|ogg|opus|wav|weba)$/i;
const VIDEO_NAME = /\.(m4v|mov|mp4|mpeg|mpg|ogv|webm)$/i;

/** What a file is likely to be by its name, until its type says. */
const kindByName = (path: string): MediaKind =>
  VIDEO_NAME.test(path) ? "video" : SOUND_NAME.test(path) ? "sound" : "media";

/**
 * A tenth of a second of silence as a WAV file, which a browser plays with no codec to
 * find: what a media element is tried with, muted and never played.
 */
const silence = (): Uint8Array<ArrayBuffer> => {
  const samples = 800;
  const bytes = new Uint8Array(44 + samples);
  const view = new DataView(bytes.buffer);
  const text = (at: number, word: string) => {
    for (let index = 0; index < word.length; index += 1)
      view.setUint8(at + index, word.charCodeAt(index));
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + samples, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  // PCM, one channel, 8,000 samples a second of 8 bits each.
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true);
  view.setUint32(28, 8000, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  text(36, "data");
  view.setUint32(40, samples, true);
  bytes.fill(128, 44);
  return bytes;
};

/**
 * Whether a media element of the page's plays an address of one kind, tried with
 * silence: its policy may take a `blob:` address, a `data:` one, both or neither.
 */
const showsIn =
  (doc: Document, put: (element: HTMLMediaElement, address: string) => void) =>
  (way: Way): Promise<boolean> =>
    new Promise((done) => {
      let address: string;
      try {
        const bytes = silence();
        address =
          way === "blob"
            ? URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }))
            : `data:audio/wav;base64,${btoa(String.fromCharCode(...bytes))}`;
      } catch {
        done(false);
        return;
      }
      const audio = doc.createElement("audio");
      audio.muted = true;
      audio.preload = "metadata";
      const settle = (shown: boolean) => {
        clearTimeout(timer);
        audio.removeEventListener("loadedmetadata", yes);
        audio.removeEventListener("error", no);
        audio.removeAttribute("src");
        audio.load();
        if (way === "blob") URL.revokeObjectURL(address);
        done(shown);
      };
      const yes = () => settle(true);
      const no = () => settle(false);
      const timer = setTimeout(no, TRY_WAIT);
      audio.addEventListener("loadedmetadata", yes);
      audio.addEventListener("error", no);
      put(audio, address);
    });

/** A file as a `data:` address. */
const dataAddress = (file: Blob): Promise<string> =>
  new Promise((done, failed) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result));
    reader.onerror = () => failed(reader.error);
    reader.readAsDataURL(file);
  });

/**
 * Follows the files the page's media elements load themselves, and a video's poster.
 * One the page's policy refuses is read through the server before Clover hears of it,
 * and given to its element in its address's place; `tell` is told as it goes, so the
 * page can say so. Returns what it owns of the page's refusals, and the way to stop.
 */
export const mediaThroughServer = (
  doc: Document,
  asks: Asks,
  can: () => boolean,
  tell: (told: MediaTold) => void = () => undefined,
  options: MediaOptions = {},
): MediaThroughServer => {
  const view = doc.defaultView;
  const Media = view?.HTMLMediaElement;
  const Video = view?.HTMLVideoElement;
  // A page has one: an earlier one lets go first, and gives the setters back.
  (Media?.prototype as Marked | undefined)?.[FOLLOWED]?.();
  const source =
    Media && Object.getOwnPropertyDescriptor(Media.prototype, "src");
  const failure =
    Media && Object.getOwnPropertyDescriptor(Media.prototype, "error");
  const poster =
    Video && Object.getOwnPropertyDescriptor(Video.prototype, "poster");
  const setSource = source?.set;
  const errorOf = failure?.get;
  const setPoster = poster?.set;
  if (!Media || !Video || !setSource || !errorOf || !setPoster)
    return { owns: () => false, stop: () => undefined };

  const {
    shows = showsIn(doc, (element, address) =>
      setSource.call(element, address),
    ),
    part = MEDIA_PART,
    most = MOST_MEDIA,
    mostAsData = MOST_MEDIA_AS_DATA,
    grace = POLICY_GRACE,
  } = options;

  const states = new WeakMap<HTMLMediaElement, Following>();
  /** The elements followed now, each until it moves on. */
  const followed = new Set<HTMLMediaElement>();
  const heard = new WeakSet<HTMLMediaElement>();
  /** What the browser said the page's policy refused a media element. */
  const blocked = new Set<string>();
  /** Files read, by address, the latest last, for an element given one again. */
  const kept = new Map<string, Blob>();
  let size = 0;
  let stopped = false;
  let way: Promise<Way | null> | null = null;

  const resolved = (raw: string): string | null => {
    try {
      return raw ? new URL(raw, doc.baseURI).href : null;
    } catch {
      return null;
    }
  };

  /*
   * While a failure is the page's to mend, the element says it has none: Clover reads
   * `error` as the element starts to load, too, where Chromium and WebKit already have
   * the refusal.
   */
  const shield = (element: HTMLMediaElement) =>
    Object.defineProperty(element, "error", {
      configurable: true,
      get: () => null,
    });
  const unshield = (element: HTMLMediaElement) =>
    Reflect.deleteProperty(element, "error");

  const says = (
    element: HTMLMediaElement,
    state: Following,
    told: MediaTold["state"],
    why?: MediaWhy,
  ) =>
    tell({
      element,
      origin: state.origin,
      state: told,
      kind: state.kind,
      loaded: state.loaded,
      ...(state.of !== undefined && { of: state.of }),
      ...(why && { why }),
    });

  /** An element let go of: what it had of the server's, and a read under way. */
  const release = (element: HTMLMediaElement, quiet = false) => {
    const state = states.get(element);
    if (!state) return;
    states.delete(element);
    followed.delete(element);
    unshield(element);
    state.reading?.abort();
    if (state.put && state.way === "blob") URL.revokeObjectURL(state.put);
    // Told only of a file the page was told of: one the server was asked for.
    if (!quiet && state.phase !== "web" && state.phase !== "held")
      says(element, state, "left");
  };

  const refusedByPolicy = (state: Following) =>
    blocked.has(named(state.address) ?? "") || blocked.has(`${state.origin}/`);

  const keep = (address: string, file: Blob) => {
    if (file.size > most || kept.has(address)) return;
    kept.set(address, file);
    size += file.size;
    for (const [oldest, each] of kept) {
      if (size <= most) break;
      kept.delete(oldest);
      size -= each.size;
    }
  };

  /** How the page's elements play what the server reads: tried once, with silence. */
  const wayShown = (): Promise<Way | null> =>
    (way ??= (async () => {
      const found = (await shows("blob"))
        ? "blob"
        : (await shows("data"))
          ? "data"
          : null;
      // Neither, this once: tried again for the next file.
      if (!found) way = null;
      return found;
    })());

  const bytesIn = (passed: Passed): Uint8Array<ArrayBuffer> => {
    try {
      return bytesOf(passed.blob);
    } catch {
      // Not base64: whatever came, it is not what the server sent.
      throw new NotPassed("host");
    }
  };

  /** The whole file, from its first part: the rest asked for a few parts at once. */
  const readOn = async (
    state: Following,
    first: Passed,
    cap: number,
    signal: AbortSignal,
    progress: () => void,
  ): Promise<Blob> => {
    const type = first.type.split(";")[0].trim();
    const head = bytesIn(first);
    state.loaded = head.byteLength;
    if (first.status === 200) {
      // Its server takes no range, and answered with the whole file.
      if (head.byteLength > cap) throw new NotRead("size");
      return new Blob([head], { type });
    }
    // An answer that is not the file is Clover's to hear of, as the element failed.
    if (first.status !== 206 || first.from !== 0) throw new NotRead("answer");
    const pieces = [new Blob([head])];
    const total = first.of;

    if (total === undefined) {
      // Its server does not say how much the file holds: on, until a part comes short.
      let last = head.byteLength;
      while (last === part) {
        signal.throwIfAborted();
        const from = state.loaded;
        if (from >= cap) throw new NotRead("size");
        const passed = await asks(state.address, {
          range: [from, from + part - 1],
          signal,
        });
        // The file ended where the last part did.
        if (passed.status === 416) break;
        if (passed.status !== 206 || passed.from !== from)
          throw new NotRead("answer");
        const bytes = bytesIn(passed);
        last = bytes.byteLength;
        if (last) pieces.push(new Blob([bytes]));
        state.loaded += last;
        progress();
      }
      if (state.loaded > cap) throw new NotRead("size");
      return new Blob(pieces, { type });
    }

    if (total > cap) throw new NotRead("size");
    if (head.byteLength !== Math.min(part, total)) throw new NotRead("answer");
    state.of = total;
    progress();
    const starts: number[] = [];
    for (let at = part; at < total; at += part) starts.push(at);
    const rest: Blob[] = [];
    let next = 0;
    const worker = async () => {
      while (next < starts.length) {
        signal.throwIfAborted();
        const index = next;
        next += 1;
        const from = starts[index];
        const to = Math.min(from + part, total) - 1;
        const passed = await asks(state.address, { range: [from, to], signal });
        if (passed.status !== 206 || passed.from !== from)
          throw new NotRead("answer");
        const bytes = bytesIn(passed);
        if (bytes.byteLength !== to - from + 1) throw new NotRead("answer");
        rest[index] = new Blob([bytes]);
        state.loaded += bytes.byteLength;
        progress();
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(PARTS_AT_ONCE, starts.length) }, worker),
    );
    return new Blob([...pieces, ...rest], { type });
  };

  /** Nothing to give the element: Clover hears, as the browser would have told it. */
  const giveUp = (
    element: HTMLMediaElement,
    state: Following,
    why?: MediaWhy,
  ) => {
    says(element, state, "failed", why);
    release(element, true);
    element.dispatchEvent(new Event("error"));
  };

  /** The file, read through the server and given to the element in its address's place. */
  const mend = (element: HTMLMediaElement, state: Following) => {
    state.phase = "reading";
    const reading = (state.reading = new AbortController());
    const { signal } = reading;
    /** The element still waits for this address: Clover has given it no other. */
    const waits = () =>
      states.get(element) === state &&
      element.getAttribute("src") === state.raw;
    const moved = () => {
      if (states.get(element) === state) release(element);
    };
    says(element, state, "reading");
    void (async () => {
      try {
        const shown = wayShown();
        let file = kept.get(state.address);
        if (!file) {
          // Its first part is asked for at once: a file of any size has one.
          const first = await asks(state.address, {
            range: [0, part - 1],
            signal,
          });
          // A part on its way as the element was let go is not read on from.
          signal.throwIfAborted();
          state.kind = kindOf(first.type, state.kind);
          const as = await shown;
          if (!as) throw new NotRead("frame");
          file = await readOn(
            state,
            first,
            as === "data" ? mostAsData : most,
            signal,
            () => says(element, state, "reading"),
          );
          keep(state.address, file);
        }
        const as = await shown;
        if (!as) throw new NotRead("frame");
        if (as === "data" && file.size > mostAsData) throw new NotRead("size");
        state.kind = kindOf(file.type, state.kind);
        state.loaded = file.size;
        state.of = file.size;
        if (!waits()) return moved();
        const put =
          as === "blob" ? URL.createObjectURL(file) : await dataAddress(file);
        if (!waits()) {
          if (as === "blob") URL.revokeObjectURL(put);
          return moved();
        }
        state.phase = "given";
        state.put = put;
        state.way = as;
        setSource.call(element, put);
      } catch (error) {
        // The element moved on, and the read was let go of with it.
        if (signal.aborted || states.get(element) !== state) return;
        giveUp(
          element,
          state,
          error instanceof NotPassed
            ? error.why
            : error instanceof NotRead && error.why !== "answer"
              ? error.why
              : undefined,
        );
      }
    })();
  };

  const onError = (event: Event) => {
    const element = event.currentTarget as HTMLMediaElement;
    // A track's failure passes by here too, on its way down: not the element's own.
    if (event.target !== element) return;
    const state = states.get(element);
    if (!state) return;
    const error = errorOf.call(element) as MediaError | null;
    // WebKit says `error` of a poster that failed, too, with none on the element.
    if (!error) return;
    if (state.phase === "web") {
      // Only what the browser will not load from there is the server's to read.
      if (error.code !== SRC_NOT_SUPPORTED || !can()) return release(element);
      event.stopImmediatePropagation();
      if (refusedByPolicy(state)) return mend(element, state);
      state.phase = "held";
      setTimeout(() => {
        if (states.get(element) !== state || state.phase !== "held") return;
        if (refusedByPolicy(state) && can()) return mend(element, state);
        // Not the page's policy: Clover hears of it now, as it was.
        release(element);
        element.dispatchEvent(new Event("error"));
      }, grace);
      return;
    }
    if (state.phase === "given") {
      // What the server read did not play here: Clover hears of it, as it is.
      says(element, state, "failed", "format");
      release(element, true);
    }
    // Shown, and failed since: Clover's to hear of.
  };

  const onLoaded = (event: Event) => {
    const element = event.currentTarget as HTMLMediaElement;
    if (event.target !== element) return;
    const state = states.get(element);
    // The page loaded it itself.
    if (state?.phase === "web") return release(element);
    if (state?.phase !== "given") return;
    state.phase = "shown";
    unshield(element);
    says(element, state, "shown");
  };

  /** Emptied: by what it was just given, or because Clover has let the element go. */
  const onEmptied = (event: Event) => {
    const element = event.currentTarget as HTMLMediaElement;
    if (event.target !== element) return;
    const state = states.get(element);
    if (state && element.getAttribute("src") !== (state.put ?? state.raw))
      release(element);
  };

  const listen = (element: HTMLMediaElement) => {
    if (heard.has(element)) return;
    heard.add(element);
    // At the element itself, where a capture listener is heard before any of Clover's.
    element.addEventListener("error", onError, true);
    element.addEventListener("loadedmetadata", onLoaded, true);
    element.addEventListener("emptied", onEmptied, true);
  };

  /** An address given to a media element, as Clover gives one. */
  const given = (element: HTMLMediaElement, value: unknown) => {
    release(element);
    const raw = String(value);
    const address = resolved(raw);
    const origin = address && originOf(address);
    const path = address ? new URL(address).pathname : "";
    if (address && origin && !stopped && can() && !STREAM.test(path)) {
      states.set(element, {
        raw,
        address,
        origin,
        phase: "web",
        kind: kindByName(path),
        loaded: 0,
      });
      followed.add(element);
      listen(element);
      shield(element);
    }
    setSource.call(element, value);
  };

  /** Videos given a poster: a picture no `fetch` covers, and no image either. */
  const posters = new Set<WeakRef<HTMLVideoElement>>();
  /** The poster each was last asked of the server for. */
  const asked = new WeakMap<HTMLVideoElement, string>();

  const givenPoster = (element: HTMLVideoElement, value: unknown) => {
    setPoster.call(element, value);
    if (stopped || !originOf(resolved(String(value)) ?? "")) return;
    for (const each of posters) if (each.deref() === element) return;
    posters.add(new WeakRef(element));
  };

  /** A poster the page's policy refused: the video's as a `data:` address, once read. */
  const posterRefused = (whole: string) => {
    for (const each of posters) {
      const element = each.deref();
      if (!element) {
        posters.delete(each);
        continue;
      }
      const raw = element.getAttribute("poster") ?? "";
      const address = resolved(raw);
      const origin = address && originOf(address);
      if (!address || !origin) continue;
      if (whole !== named(address) && whole !== `${origin}/`) continue;
      if (asked.get(element) === address || !can()) continue;
      asked.set(element, address);
      asks(address).then(
        (passed) => {
          const type = passed.type.split(";")[0].trim();
          const came =
            passed.status >= 200 && passed.status <= 299 && !!passed.blob;
          if (came && element.getAttribute("poster") === raw)
            setPoster.call(
              element,
              `data:${type || "application/octet-stream"};base64,${passed.blob}`,
            );
        },
        () => undefined,
      );
    }
  };

  const onRefused = (event: Event) => {
    const { blockedURI, disposition, effectiveDirective, violatedDirective } =
      event as SecurityPolicyViolationEvent;
    if (disposition === "report") return;
    const directive = effectiveDirective || violatedDirective || "";
    // An address whole, or its origin alone; a scheme by itself names neither.
    const whole = named(blockedURI ?? "");
    if (!whole || !originOf(whole)) return;
    if (/^media-src/.test(directive)) {
      if (blocked.size >= MOST_BLOCKED) blocked.clear();
      blocked.add(whole);
    } else if (/^img-src/.test(directive)) posterRefused(whole);
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    Object.defineProperty(Media.prototype, "src", source);
    Object.defineProperty(Video.prototype, "poster", poster);
    if ((Media.prototype as Marked)[FOLLOWED] === stop)
      Reflect.deleteProperty(Media.prototype, FOLLOWED);
    doc.removeEventListener("securitypolicyviolation", onRefused, true);
    for (const element of [...followed]) release(element);
    kept.clear();
    size = 0;
  };

  Object.defineProperty(Media.prototype, "src", {
    ...source,
    set(this: HTMLMediaElement, value: unknown) {
      given(this, value);
    },
  });
  Object.defineProperty(Video.prototype, "poster", {
    ...poster,
    set(this: HTMLVideoElement, value: unknown) {
      givenPoster(this, value);
    },
  });
  Object.defineProperty(Media.prototype, FOLLOWED, {
    configurable: true,
    value: stop,
  });
  doc.addEventListener("securitypolicyviolation", onRefused, true);

  return {
    owns: (refused) => {
      const whole = named(refused);
      if (!whole) return false;
      for (const element of followed) {
        const state = states.get(element);
        if (
          state &&
          (whole === named(state.address) || whole === `${state.origin}/`)
        )
          return true;
      }
      return false;
    },
    stop,
  };
};
