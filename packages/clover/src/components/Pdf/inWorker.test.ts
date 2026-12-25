/*
 * What Clover adds to PDF.js's worker, its scope stood in for by the page's. The worker
 * itself runs in browsers alone (`e2e/specs/pdf-engine.spec.ts`).
 */
const methods: [object, string][] = [
  [Promise, "withResolvers"],
  [Promise, "try"],
  [URL, "parse"],
  [Map.prototype, "getOrInsert"],
  [Map.prototype, "getOrInsertComputed"],
  [WeakMap.prototype, "getOrInsertComputed"],
  [Math, "sumPrecise"],
  [Uint8Array.prototype, "toHex"],
  [ArrayBuffer.prototype, "transferToFixedLength"],
];

const load = () => import("./inWorker");

let own: (PropertyDescriptor | undefined)[];
beforeEach(() => {
  vi.resetModules();
  own = methods.map(([target, name]) =>
    Object.getOwnPropertyDescriptor(target, name),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  methods.forEach(([target, name], i) => {
    delete (target as any)[name];
    if (own[i]) Object.defineProperty(target, name, own[i]!);
  });
});

describe("the methods the oldest browsers lack", () => {
  it("are there before PDF.js runs, and no loop meets them", async () => {
    for (const [target, name] of methods) delete (target as any)[name];
    await load();
    for (const [target, name] of methods) {
      expect((target as any)[name], name).toBeTypeOf("function");
      expect(Object.keys(target), name).not.toContain(name);
    }
    const added: string[] = [];
    for (const key in new Map()) added.push(key);
    expect(added).toEqual([]);
  });

  it("work as the browsers' own", async () => {
    for (const [target, name] of methods) delete (target as any)[name];
    await load();
    const map: any = new Map([["a", 1]]);
    expect(map.getOrInsert("b", 2)).toBe(2);
    expect(map.getOrInsertComputed("c", (key: string) => `${key}!`)).toBe("c!");
    expect([...map.keys()]).toEqual(["a", "b", "c"]);
    expect((new Uint8Array([1, 255]) as any).toHex()).toBe("01ff");
    expect((new ArrayBuffer(4) as any).transferToFixedLength(2)).toHaveProperty(
      "byteLength",
      2,
    );
    expect((Math as any).sumPrecise([0.1, 0.2, 0.3])).toBe(0.6);
    await expect((Promise as any).try(() => 1)).resolves.toBe(1);
  });

  it("are left alone where the browser has them", async () => {
    const theirs = vi.fn();
    for (const [target, name] of methods)
      Object.defineProperty(target, name, {
        value: theirs,
        configurable: true,
        writable: true,
      });
    await load();
    for (const [target, name] of methods)
      expect((target as any)[name], name).toBe(theirs);
  });
});

describe("what PDF.js leaves unheard", () => {
  const unheard = (message: string) => {
    const event = new Event("unhandledrejection", { cancelable: true });
    window.dispatchEvent(Object.assign(event, { reason: { message } }));
    return !event.defaultPrevented;
  };

  it("is no error in the console where its document was closed", async () => {
    await load();
    expect(unheard("Worker was terminated.")).toBe(false);
    expect(unheard("Worker was terminated")).toBe(false);
    expect(unheard("Bad thing")).toBe(true);
  });
});

describe("the decoders in JavaScript", () => {
  const jbig2 = () => ({});
  const loads = () =>
    vi.fn(() => {
      vi.stubGlobal("cloverPdfDecoders", { "jbig2.js": jbig2 });
    });

  it("are named for the worker beside them", async () => {
    const { decodersUrl } = await load();
    for (const [worker, decoders] of [
      ["https://a.org/js/pdf-worker.js", "https://a.org/js/pdf-decoders.js"],
      [
        "https://a.org/pdfjs-worker-x1.js",
        "https://a.org/pdfjs-decoders-x1.js",
      ],
      [
        "https://a.org/worker/pdf-worker.js?v=2",
        "https://a.org/worker/pdf-decoders.js?v=2",
      ],
      // No worker of ours by its name: no other file is guessed at.
      [
        "https://a.org/worker/pdf.js?worker",
        "https://a.org/worker/pdf.js?worker",
      ],
      ["blob:https://a.org/3f0c", "blob:https://a.org/3f0c"],
    ])
      expect(decodersUrl(worker)).toBe(decoders);
  });

  it("are those the page sent, where it sent them", async () => {
    vi.stubGlobal("cloverPdfDecoders", { "jbig2.js": jbig2 });
    const importScripts = loads();
    vi.stubGlobal("importScripts", importScripts);
    const { decoder } = await load();
    await expect(decoder("jbig2.js")).resolves.toBe(jbig2);
    expect(importScripts).not.toHaveBeenCalled();
  });

  it("else come from the file beside the worker, by its real address, once", async () => {
    vi.stubGlobal("cloverPdfWorker", "https://cdn.org/assets/pdf-worker.js");
    const importScripts = loads();
    vi.stubGlobal("importScripts", importScripts);
    const { decoder } = await load();
    await expect(decoder("jbig2.js")).resolves.toBe(jbig2);
    await expect(decoder("jbig2.js")).resolves.toBe(jbig2);
    expect(importScripts.mock.calls).toEqual([
      ["https://cdn.org/assets/pdf-decoders.js"],
    ]);
  });

  it("are asked for by a type where the page has Trusted Types", async () => {
    vi.stubGlobal("cloverPdfWorker", "https://a.org/pdf-worker.js");
    const createPolicy = vi.fn((name: string, rules: any) => ({
      createScriptURL: (url: string) => ({
        trusted: rules.createScriptURL(url),
      }),
    }));
    vi.stubGlobal("trustedTypes", { createPolicy });
    const importScripts = loads();
    vi.stubGlobal("importScripts", importScripts);
    const { decoder } = await load();
    await decoder("jbig2.js");
    expect(createPolicy.mock.calls[0][0]).toBe("clover");
    expect(importScripts.mock.calls).toEqual([
      [{ trusted: "https://a.org/pdf-decoders.js" }],
    ]);
  });

  it("say how to serve them where they are not there", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("cloverPdfWorker", "https://a.org/pdf-worker.js");
    vi.stubGlobal("importScripts", () => {
      throw new Error("404");
    });
    const { decoder } = await load();
    await expect(decoder("jbig2.js")).rejects.toThrow("404");
    expect(warn.mock.calls[0][0]).toContain("@nulib/clover/pdf-decoders.js");
    warn.mockRestore();
  });

  it("never start the worker again inside itself", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("cloverPdfWorker", "https://a.org/renamed.js");
    const importScripts = vi.fn();
    vi.stubGlobal("importScripts", importScripts);
    const { decoder } = await load();
    await expect(decoder("jbig2.js")).rejects.toThrow("No decoders beside");
    expect(importScripts).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe("a picture PDF.js gave up on", () => {
  const evaluator = { pageIndex: 4, idFactory: { getDocId: () => "g_x1_d0" } };
  const said = async (say: (worker: any) => void) => {
    const post = vi.fn();
    vi.stubGlobal("postMessage", post);
    say(await load());
    return post.mock.calls.map(([message]) => message);
  };

  it("is told to the page: its document, its page and its size", async () => {
    expect(await said(({ unread }) => unread(evaluator, 2550, 3300))).toEqual([
      {
        cloverUnread: {
          docId: "x1_d0",
          pageIndex: 4,
          width: 2550,
          height: 3300,
        },
      },
    ]);
    // PDF.js could not read its size either.
    expect(
      (await said(({ unread }) => unread(evaluator, undefined, "wide")))[0]
        .cloverUnread,
    ).toMatchObject({ width: 0, height: 0 });
  });

  it("is told of an object it left out only where that is a picture", async () => {
    const dict = (entries: Record<string, unknown>) => ({
      get: (key: string, other = key) => entries[key] ?? entries[other],
    });
    const objects = dict({
      scan: {
        dict: dict({ Subtype: { name: "Image" }, Width: 10, Height: 20 }),
      },
      form: { dict: dict({ Subtype: { name: "Form" } }) },
    });
    const broken = {
      get: () => {
        throw new Error("no such object");
      },
    };
    expect(
      (
        await said(({ unreadObject }) => {
          unreadObject(evaluator, objects, "scan");
          unreadObject(evaluator, objects, "form");
          unreadObject(evaluator, objects, "nothing");
          unreadObject(evaluator, broken, "scan");
        })
      ).map((message) => message.cloverUnread),
    ).toEqual([{ docId: "x1_d0", pageIndex: 4, width: 10, height: 20 }]);
  });
});
