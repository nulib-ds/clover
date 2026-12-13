/**
 * Test helper: hls.js, as far as Clover drives it (`useMediaElement`), for
 * `vi.mock("hls.js", () => import("../testing/hls"))`. Its instances' calls are `hls`'s
 * mocks, whether it can run is `hls.supported`, and `sendHlsError` sends an error to the
 * listeners of the last one made, as hls.js does: `fatal` settled.
 */
export const hls = {
  supported: true,
  /** Called with what each instance was made with: its loader, or its `xhrSetup`. */
  made: vi.fn(),
  on: vi.fn(),
  loadSource: vi.fn(),
  attachMedia: vi.fn(),
  destroy: vi.fn(),
};

type Listener = (event: string, data: Record<string, unknown>) => void;

/*
 * A class, not `vi.fn()`: `restoreAllMocks` after a test would strip a mocked
 * constructor's implementation, and the next `new Hls()` would have no methods.
 */
export default class Hls {
  static isSupported = () => hls.supported;
  static Events = { ERROR: "hlsError" };
  /** The last one made, which `sendHlsError` sends to. */
  static last: Hls | undefined;
  listeners: Array<[string, Listener]> = [];
  constructor(config?: Record<string, unknown>) {
    hls.made(config);
    Hls.last = this;
  }
  on(event: string, listener: Listener) {
    hls.on(event, listener);
    this.listeners.push([event, listener]);
  }
  loadSource(src: string) {
    hls.loadSource(src);
  }
  attachMedia(media: HTMLMediaElement) {
    hls.attachMedia(media);
  }
  destroy() {
    hls.destroy();
    this.listeners = [];
  }
}

/**
 * A network error, as hls.js sends one: `manifestLoadError`, a playlist that answered
 * 401, 403 or 404 or that CORS refused, which it never retries and so is fatal; or
 * `fragLoadError`, a segment it may try again or find elsewhere.
 */
export function sendHlsError(error: { fatal: boolean; details: string }) {
  for (const [event, listener] of Hls.last?.listeners ?? []) {
    if (event === Hls.Events.ERROR)
      listener(event, { type: "networkError", ...error });
  }
}
