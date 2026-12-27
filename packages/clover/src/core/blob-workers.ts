/*
 * Whether the page lets a worker start from a `blob:` URL, as the workers Clover brings in
 * its own code do (MapLibre's, PDF.js's), and one served from another host, which starts
 * from a `blob:` that loads it. A strict Content Security Policy's `worker-src` keeps
 * workers to the page's own hosts, and its Trusted Types refuse a worker from a string.
 */
let allowed: Promise<boolean> | undefined;
const said = new Set<string>();

/** How long a browser has to answer, by its worker's word or its refusal. */
const WAIT = 30_000;

/**
 * Asked once for the page, of a worker of nothing, before a worker is started or handed on
 * that way: a refusal comes later than its start. Where it is refused, `refused` says so in
 * the console, once: what needs the worker, and how to serve it. No answer in half a minute
 * is a no as well, for now: the next to need a worker asks again.
 */
export async function blobWorkersAllowed(refused: string): Promise<boolean> {
  const ok = await (allowed ??= new Promise((resolve) => {
    const probe = URL.createObjectURL(
      new Blob(["postMessage(0)"], { type: "text/javascript" }),
    );
    let worker: Worker | undefined;
    const done = (ok: boolean) => {
      clearTimeout(silent);
      worker?.terminate();
      URL.revokeObjectURL(probe);
      resolve(ok);
    };
    const silent = setTimeout(() => {
      allowed = undefined;
      done(false);
    }, WAIT);
    try {
      worker = new Worker(probe);
      worker.onmessage = () => done(true);
      worker.onerror = () => done(false);
    } catch {
      done(false);
    }
  }));
  if (!ok && !said.has(refused)) {
    said.add(refused);
    console.warn(refused);
  }
  return ok;
}
