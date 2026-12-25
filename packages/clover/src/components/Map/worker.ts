import { blobWorkersAllowed } from "../../core/blob-workers";
import { source, version } from "./maplibre-worker";

// Loaded with it, MapLibre's stylesheet for a page that has none.
export { mapLibreSheet } from "./sheet";

let url: string | undefined;
let warned = false;

/**
 * The worker Clover brings, as a blob URL made once for every map. Nothing where it has
 * none (in source, as the docs and tests run it), or where it was built from another
 * MapLibre than the one running, whose messages it may not read. Loaded with MapLibre.
 */
export function bundledWorkerUrl(running: string | undefined) {
  if (!source || typeof URL.createObjectURL !== "function") return;
  if (version && running && version !== running) {
    if (!warned) {
      warned = true;
      console.warn(
        `Clover: its map worker is MapLibre ${version}'s, and MapLibre ${running} is running; serve ${running}'s worker with setMapWorkerUrl.`,
      );
    }
    return;
  }
  return (url ??= URL.createObjectURL(
    new Blob([source], { type: "text/javascript" }),
  ));
}

/**
 * Whether MapLibre can start a worker from a `blob:` URL here, asked before it is handed
 * one that does (Clover's, or one on another host, which MapLibre wraps in one). Where it
 * can't, the map says it could not be shown, and the console how to serve the worker.
 */
export const mapWorkerAllowed = () =>
  blobWorkersAllowed(
    "Clover: this page's Content Security Policy refuses a worker from a blob: URL, as MapLibre's map needs one. Serve maplibre-gl/dist/maplibre-gl-worker.mjs from your site and name it with setMapWorkerUrl.",
  );
