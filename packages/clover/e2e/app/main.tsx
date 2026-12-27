/**
 * The end-to-end harness: one scene of @nulib/clover, chosen by the query string, over
 * the package's source.
 *
 *   ?scene=viewer|items|document|gallery|composed|collection|map|panel|canvas|timeline|scene|pdf|rooted|search|edge|split|read-more|passage
 *                                          what to render (default
 *                                          viewer, in its Default template; document
 *                                          and gallery are the Viewer in those
 *                                          templates); `composed` publishes the viewport
 *                                          channel as `window.__viewport` for gesture
 *                                          tests; `map` is a Root's Map, on the style
 *                                          `https://fixtures.test/map-style.json`, which
 *                                          its spec serves; `panel` is an accordion of a
 *                                          site's own sections, long named and full of
 *                                          links, in a narrow scrolling pane;
 *                                          `collection` is a Root's title, its
 *                                          CollectionSelect, its Status and the Canvas;
 *                                          `canvas`, `timeline`, `scene` and `pdf` are
 *                                          a Canvas, a Timeline, a Scene and a Pdf
 *                                          alone, loading the content themselves;
 *                                          `rooted` is one part in a Root (`&part=`)
 *                                          that has no Body, or one after it (`&body=1`);
 *                                          `compare` is the Scene twice, drawn by
 *                                          three.js and by Clover's own renderer;
 *                                          `search` is a Root's Search by itself, its
 *                                          field held as the page scrolls its results;
 *                                          `edge` is a Root's Body, Thumbnail, Contents
 *                                          and Transcript on the page itself, nothing
 *                                          of the page's around them to clip them, or
 *                                          one part (`&part=`) after a Body;
 *                                          `split` is one of the twenty layouts of a
 *                                          Split (`../split-layouts.ts`), as wide as
 *                                          the page; `read-more` is text cut short in a
 *                                          Root's ReadMore; `passage` is a story of
 *                                          Passages beside a Body held in sight
 *   &layout=<key>                          (split) which layout: `end`, `both`, `never`…
 *   &cut=<key>                             (read-more) what cuts which text short:
 *                                          `clamp`, `label`… (`CUT`)
 *   &part=Canvas|Timeline|Scene|Pdf|Rendering
 *                                          (rooted) which part: a Rendering is of the
 *                                          Canvas in view, a link of the view's own
 *   &and=<url>                             (pdf) a second one, of this resource's own
 *   &of=works                              (passage) a story of two works
 *   &within=box                            (passage) the story in a box that scrolls,
 *                                          not in the page
 *   &engine=clover|three                   (scene) what draws the Scene's models
 *   &model=<glTF url>                      (scene, compare) a Scene of this one model
 *   &navigator=1                           (composed) show the Canvas's navigator
 *   &content=<url or content state>        its iiifContent, until the page gives it
 *                                          another (a `content` event on the window,
 *                                          the next one its `detail`)
 *   &body=1                                (rooted) a Body before the part, whose view
 *                                          the page moves (a `view` event on the window,
 *                                          the next Canvas's id its `detail`)
 *                                          (rooted) an `own` event gives the part an
 *                                          iiifContent of its own, or none
 *   &height=<length>                       (map) how tall the map is
 *   &inset=1                               (map) the map in an Inset, a thumb of itself
 *                                          till it is expanded
 *   &perView=<n>                           (items) a slider of n items to a view, in
 *                                          place of the list
 *   &own=1                                 (items) each item the page's own
 *                                          (`renderItem`), its label alone
 *   &css=0                                 leave the stylesheet out (the plain layout)
 *   &css=base|spacing                      base.css alone, or base.css then spacing.css
 *                                          (`build/tiers.mjs`), in place of styles.css
 *   &headers=1                             send `X-Clover: e2e` and credentials
 *   &fetch=1                               ask through a `fetch` of the page's own,
 *                                          which keeps each address asked for on
 *                                          `window.__asked`
 *   &panel=tabs|accordion                  the information panel's sections as tabs or boxes
 *   &panel=none                            (gallery) no information panel in its lightbox
 *   &renders=frame|elsewhere|box|still|placed|late
 *                                          (viewer, document, gallery) a renderer of the
 *                                          page's own for one Canvas: a frame of this
 *                                          site's (`../frame.ts`), one of another site's,
 *                                          a box that scrolls and takes focus, as a PDF
 *                                          viewer's pages do, or a view that takes none,
 *                                          raised as a map library's layers are; or one
 *                                          with a bar of its own, where it places its
 *                                          Body's controls, there from the start or not
 *                                          until the page says so (a `bar` event on the
 *                                          window, which puts it away again too);
 *                                          the page has a button after the Viewer
 *   &canvas=<n>                            which Canvas it is for, from 1 (default 1)
 *   &print=1                               (viewer, document, gallery) offer Print in
 *                                          Download
 *   &header=false|collection               (viewer) Default's `header`: none, or the
 *                                          Collection's line alone
 *   &sections=about,map,…                  (viewer) the panel's sections it may have
 *   &debug=1                               a fixed readout of the media element and the
 *                                          controls, for devices with no console at hand
 *   &host=grid|flex                        the page lays the scene out in a grid track or
 *                                          a flex row (given the rest of the row), as a
 *                                          page's own layout may
 */
import React from "react";
import { createRoot } from "react-dom/client";

import Viewer, * as Clover from "../../src/index";
import { Map, setMapWorkerUrl } from "../../src/map/index";
import { registerThreeEngine } from "../../src/three/index";
import * as Templates from "../../src/templates/index";
import { ELSEWHERE, FRAME } from "../frame";
import { splitScene } from "../SplitScene";
import { layoutOf } from "../split-layouts";
import mapWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

const params = new URLSearchParams(location.search);
// Clover's interface language chosen (`&lng=fr`), as a visitor would, before anything
// renders.
if (params.get("lng"))
  void Clover.initCloverI18n().chooseInterfaceLanguage(params.get("lng")!);
const scene = params.get("scene") ?? "viewer";
// The scene, for the page's own styles (`index.html`): the `split` scene has no margin.
document.body.dataset.scene = scene;
const SplitScene = splitScene(Clover);
// The page's own layout around the scene (`&host=grid`, `&host=flex`; `index.html`).
const host = params.get("host");
if (host === "grid" || host === "flex")
  document.getElementById("app")!.dataset.host = host;
const perView = Number(params.get("perView")) || undefined;
/** Whether a Root, a Viewer or a Canvas alone numbers its annotations (`&numbers=1`). */
const numbered = params.get("numbers") === "1";
/** Whether a Viewer offers Print (`&print=1`). */
const printed = params.get("print") === "1";
const headerParam = params.get("header");
const header =
  headerParam === "false"
    ? false
    : headerParam === "collection"
      ? "collection"
      : undefined;
let content = params.get("content") ?? "https://fixtures.test/0009-book-1.json";
const panelLayout = (["tabs", "accordion"] as const).find(
  (layout) => layout === params.get("panel"),
);
/** The panel's sections it may have (`&sections=about,map`): the Map only when named. */
const panelSections = params.get("sections")?.split(",") as
  | Clover.PanelSection[]
  | undefined;
/** All of the Body, as a renderer of the page's own takes it. */
const FILL: React.CSSProperties = {
  position: "absolute",
  inset: 0,
  width: "100%",
  height: "100%",
  margin: 0,
  border: 0,
  background: "#fff",
};

/** A view with a bar of its own for its Body's controls, there or not as the page says. */
function Barred({
  children,
  starts,
}: Clover.BodyRendererProps & { starts: boolean }) {
  const [bar, setBar] = React.useState(starts);
  React.useEffect(() => {
    const flip = () => setBar((shown) => !shown);
    addEventListener("bar", flip);
    return () => removeEventListener("bar", flip);
  }, []);
  return (
    <div style={{ ...FILL, background: "#888" }}>
      {bar && <div className="bar">{children}</div>}
      <p>Nothing else here takes focus.</p>
    </div>
  );
}

/** What a renderer of the page's own shows (`&renders=`), whatever its Canvas paints. */
const RENDERED: Record<
  string,
  React.ComponentType<Clover.BodyRendererProps>
> = {
  frame: () => (
    <iframe title="A view of the page's own" srcDoc={FRAME} style={FILL} />
  ),
  elsewhere: () => (
    <iframe title="A view of the page's own" src={ELSEWHERE} style={FILL} />
  ),
  box: () => (
    <div
      role="region"
      aria-label="A view of the page's own"
      tabIndex={0}
      style={{ ...FILL, overflow: "auto" }}
    >
      <p style={{ height: "300%" }}>It scrolls.</p>
    </div>
  ),
  // Raised, as a map library's layers are, and gray, as a picture is.
  still: () => (
    <p style={{ ...FILL, zIndex: 400, background: "#888" }}>
      Nothing here takes focus.
    </p>
  ),
  placed: (props) => <Barred {...props} starts />,
  late: (props) => <Barred {...props} starts={false} />,
};
const rendered = RENDERED[params.get("renders") ?? ""];
const renderers: Clover.BodyRenderer[] | undefined = rendered && [
  {
    match: ({ canvases }) =>
      canvases.some((canvas) =>
        String(canvas.id).endsWith(`/canvas/${params.get("canvas") ?? 1}`),
      ),
    component: rendered,
  },
];

/** A Scene of one model, at its origin, for `&model=`. */
const modelScene = (src: string) => ({
  id: `${src}#scene`,
  type: "Scene",
  label: { none: [src.split("/").pop() ?? src] },
  items: [
    {
      id: `${src}#page`,
      type: "AnnotationPage",
      items: [
        {
          id: `${src}#painting`,
          type: "Annotation",
          motivation: ["painting"],
          body: { id: src, type: "Model" },
          target: { id: `${src}#scene`, type: "Scene" },
        },
      ],
    },
  ],
});
/** The one part of the `rooted` scene. */
const Part = Clover[
  params.get("part") as "Canvas" | "Timeline" | "Scene" | "Pdf" | "Rendering"
] as React.ComponentType<{ of?: "canvas"; iiifContent?: string }>;
const model = params.get("model");
const engine = params.get("engine") === "three" ? "three" : "clover";
// three.js is opt-in, as a page opts in (`@nulib/clover/three`): the harness does.
registerThreeEngine();
/** A `fetch` of the page's own: the browser's, each address it is asked for kept. */
const asked: string[] = [];
(window as unknown as { __asked: string[] }).__asked = asked;
const pageFetch: typeof fetch = (input, init) => {
  asked.push(
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.href
        : input.url,
  );
  return fetch(input, init);
};
const request =
  params.get("headers") === "1"
    ? { headers: { "X-Clover": "e2e" }, credentials: "include" as const }
    : params.get("fetch") === "1"
      ? { fetch: pageFetch }
      : undefined;

/** The `panel` scene's sections: a site's own, named at length, each a list of links. */
const PANEL_SECTIONS = [
  ["notes", "Notes on this work", 24],
  ["provenance", "Provenance notes", 24],
  ["map", "Map", 4],
  ["contents", "Inhaltsverzeichnis", 4],
] as const;

/** The viewport channel, on `window`, so a spec can tell that a gesture moved the camera. */
function ViewportProbe() {
  const { clover } = Clover.useClover();
  React.useEffect(
    () =>
      clover.viewport.subscribe((view) => {
        (window as any).__viewport = view;
      }),
    [clover],
  );
  return null;
}

/**
 * The Scene twice, drawn by three.js and by Clover's own renderer, three.js once Clover's
 * has its models: two downloads at once of a model Chrome cannot cache fail one of them
 * (`ERR_CACHE_WRITE_FAILURE`), and only Clover's loads share one.
 */
function Compare() {
  const [cloverDone, setCloverDone] = React.useState(false);
  const clover = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const host = clover.current;
    if (!host) return;
    const check = () => {
      const status = host
        .querySelector("[data-testid='clover-scene']")
        ?.getAttribute("data-status");
      if (status && status !== "loading") setCloverDone(true);
    };
    const watch = new MutationObserver(check);
    watch.observe(host, { attributes: true, childList: true, subtree: true });
    check();
    return () => watch.disconnect();
  }, []);
  return (
    <div style={{ display: "flex", gap: "1rem", height: "70vh" }}>
      {(["three", "clover"] as const).map((each) => (
        <figure key={each} style={{ flex: 1, margin: 0 }}>
          <figcaption>{each === "three" ? "three.js" : "Clover"}</figcaption>
          <div
            ref={each === "clover" ? clover : undefined}
            style={{ height: "calc(100% - 2rem)" }}
          >
            {(each === "clover" || cloverDone) && (
              <Clover.Scene
                {...(model
                  ? { scene: modelScene(model) }
                  : { iiifContent: content })}
                options={{ request }}
                engine={each}
              />
            )}
          </div>
        </figure>
      ))}
    </div>
  );
}

const WORDS = "Words, and more words. ".repeat(40);

/** A component of the page's own, which passes on nothing it is given. */
const Note = () => <p className="note">{WORDS}</p>;

/**
 * Text cut short, each its own way: in its `style`, or by the page's CSS (`.note`,
 * `index.html`), which does not leave it alone once it is open. `read-more.spec.ts` gives
 * the same as elements.
 */
const CUT: Record<string, React.ReactElement> = {
  clamp: (
    <p
      style={{
        display: "-webkit-box",
        WebkitBoxOrient: "vertical",
        WebkitLineClamp: 2,
        overflow: "hidden",
      }}
    >
      {WORDS}
    </p>
  ),
  height: <p style={{ height: "3em", overflow: "hidden" }}>{WORDS}</p>,
  "max-height": <p style={{ maxHeight: "3em", overflow: "hidden" }}>{WORDS}</p>,
  css: <p className="note">{WORDS}</p>,
  label: <Clover.Label className="note" />,
  "label-style": (
    <Clover.Label style={{ maxHeight: "3em", overflow: "hidden" }} />
  ),
  value: <Clover.Value className="note" value={{ en: [WORDS] }} />,
  "value-style": (
    <Clover.Value
      style={{ maxHeight: "3em", overflow: "hidden" }}
      value={{ en: [WORDS] }}
    />
  ),
  own: <Note />,
};

/**
 * A story in five passages, over a Manifest of `fixtures.ts`'s own making: the whole of its
 * first Canvas, two places on it, one on its second, and all of its first again.
 * `passage.spec.ts` gives the same as elements. Of several works, it goes from the Root's
 * own to a place on the next, stays there for another, and comes back.
 */
const passagesOf = (
  manifest: string,
  works: boolean,
): { says: string; target?: string; manifestId?: string }[] => {
  const canvas = `${manifest.replace(/\.json$/, "")}/canvas`;
  if (works) {
    const next = manifest.replace(/\d+\.json$/, "3.json");
    return [
      { says: "The first work" },
      { says: "A place on it", target: "#xywh=100,100,300,200" },
      {
        says: "The next work",
        manifestId: next,
        target: "#xywh=200,300,400,300",
      },
      {
        says: "Its second page",
        target: `${next.replace(/\.json$/, "")}/canvas/2#xywh=600,1100,300,200`,
      },
      { says: "The first again", manifestId: manifest },
    ];
  }
  return [
    { says: "The whole", target: undefined },
    { says: "Its top", target: "#xywh=100,100,300,200" },
    { says: "Its foot", target: `${canvas}/1#xywh=600,1100,300,200` },
    { says: "The next page", target: `${canvas}/2#xywh=200,300,400,300` },
    { says: "The whole again", target: `${canvas}/1` },
  ];
};

/** A Map in an Inset: a thumb of itself, then, expanded, one to move. */
function InsetMap() {
  const [expanded, setExpanded] = React.useState(false);
  return (
    <Clover.Inset
      label="Expand map"
      expandId="expand-map"
      expanded={expanded}
      onExpand={() => setExpanded(true)}
      style={expanded ? { height: "16rem" } : undefined}
    >
      <Map
        styleUrl="https://fixtures.test/map-style.json"
        items={false}
        navigable={expanded}
        style={
          expanded
            ? ({ "--clover-map-height": "16rem" } as React.CSSProperties)
            : undefined
        }
      />
    </Clover.Inset>
  );
}

function Scene() {
  const [, showAnother] = React.useReducer((count: number) => count + 1, 0);
  const [moved, move] = React.useState<string>();
  const [own, giveOwn] = React.useState<string>();
  React.useEffect(() => {
    const given = (event: Event) => {
      content = (event as CustomEvent<string>).detail;
      showAnother();
    };
    const view = (event: Event) => move((event as CustomEvent<string>).detail);
    const part = (event: Event) =>
      giveOwn((event as CustomEvent<string | null>).detail ?? undefined);
    addEventListener("content", given);
    addEventListener("view", view);
    addEventListener("own", part);
    return () => {
      removeEventListener("content", given);
      removeEventListener("view", view);
      removeEventListener("own", part);
    };
  }, []);
  switch (scene) {
    case "items":
      return (
        <Clover.Root iiifContent={content} request={request}>
          <Clover.Label as="h1" />
          <Clover.Label of="canvas" as="p" data-testid="canvas-label" />
          <Clover.Items
            layout={perView ? "slider" : "list"}
            perView={perView}
            renderItem={
              params.get("own") === "1"
                ? (item) => <Clover.Value value={item.label} />
                : undefined
            }
          />
          <button type="button">After the items</button>
        </Clover.Root>
      );
    case "composed":
      return (
        <Clover.Root
          iiifContent={content}
          request={request}
          annotationNumbers={numbered}
        >
          <Clover.Label as="h1" />
          <Clover.Body
            style={{ height: "60vh" }}
            navigator={params.get("navigator") === "1"}
          />
          <Clover.Items layout="pager" />
          <ViewportProbe />
        </Clover.Root>
      );
    case "collection":
      return (
        <Clover.Root iiifContent={content} request={request}>
          <Clover.Label as="h1" />
          <Clover.CollectionSelect />
          <Clover.Status loading={false} />
          <Clover.Body style={{ height: "60vh" }} />
          <button type="button">After the Canvas</button>
        </Clover.Root>
      );
    case "map":
      return (
        <Clover.Root iiifContent={content} request={request}>
          <Clover.Label of="canvas" as="p" data-testid="canvas-label" />
          {params.get("inset") ? (
            <InsetMap />
          ) : (
            <Map
              styleUrl="https://fixtures.test/map-style.json"
              style={
                {
                  "--clover-map-height": params.get("height") ?? undefined,
                } as React.CSSProperties
              }
            />
          )}
          <button type="button">After the map</button>
        </Clover.Root>
      );
    case "panel":
      // A template's pane, as narrow as a phone's, of a height of its own: the open
      // section scrolls in a box between the headings, or, too short, the pane does.
      return (
        <Clover.Root iiifContent={content} request={request}>
          <div
            data-testid="pane"
            style={{ width: "15rem", height: "24rem", overflowY: "auto" }}
          >
            <Clover.Panel layout="accordion">
              {PANEL_SECTIONS.map(([value, label, count]) => (
                <Clover.Tab key={value} value={value} label={label}>
                  <ul>
                    {Array.from({ length: count }, (_, index) => (
                      <li key={index}>
                        <a href={`#${value}-${index + 1}`}>
                          {label}, {index + 1}
                        </a>
                      </li>
                    ))}
                  </ul>
                </Clover.Tab>
              ))}
            </Clover.Panel>
          </div>
          <button type="button">After the panel</button>
        </Clover.Root>
      );
    case "edge":
      // On the page itself: what reaches past a part, the page scrolls, as nothing clips it.
      if (Part)
        return (
          <Clover.Root iiifContent={content} request={request}>
            <Clover.Body style={{ height: "20rem" }} />
            <Part />
          </Clover.Root>
        );
      return (
        <Clover.Root iiifContent={content} request={request}>
          <Clover.Label as="h1" />
          <Clover.Body style={{ height: "20rem" }} />
          <Clover.Thumbnail />
          <Clover.Contents />
          <Clover.Transcript />
        </Clover.Root>
      );
    case "split":
      return (
        <SplitScene layout={layoutOf(params.get("layout"))} content={content} />
      );
    case "read-more":
      return (
        <Clover.Root iiifContent={content} request={request}>
          <Clover.ReadMore>{CUT[params.get("cut") ?? "clamp"]}</Clover.ReadMore>
          <button type="button">After the text</button>
        </Clover.Root>
      );
    case "passage":
      return (
        <Clover.Root iiifContent={content} request={request}>
          <ViewportProbe />
          <div className="story" data-within={params.get("within") ?? "page"}>
            <div>
              <Clover.Body />
            </div>
            <div className="words" tabIndex={0} role="group" aria-label="Story">
              {passagesOf(content, params.get("of") === "works").map(
                ({ says, ...about }) => (
                  <Clover.Passage key={says} as="section" {...about}>
                    <h2>{says}</h2>
                    <p>
                      <a href="#more">{`More on ${says.toLowerCase()}`}</a>
                    </p>
                  </Clover.Passage>
                ),
              )}
            </div>
          </div>
        </Clover.Root>
      );
    case "search":
      // No box of its own to scroll in: the page scrolls its results under its field.
      return (
        <Clover.Root iiifContent={content} request={request}>
          <Clover.Label as="h1" />
          <Clover.Search sticky />
        </Clover.Root>
      );
    case "canvas":
      return (
        <div style={{ height: "60vh" }}>
          <Clover.Canvas
            iiifContent={content}
            options={{ request }}
            annotationNumbers={numbered}
          />
        </div>
      );
    case "timeline":
      return (
        <div style={{ height: "60vh" }}>
          <Clover.Timeline iiifContent={content} options={{ request }} />
        </div>
      );
    case "scene":
      return (
        <div style={{ height: "60vh" }}>
          <Clover.Scene
            {...(model
              ? { scene: modelScene(model) }
              : { iiifContent: content })}
            options={{ request }}
            engine={engine}
          />
        </div>
      );
    case "pdf":
      return (
        <>
          {[content, params.get("and")].map(
            (each, at) =>
              each && (
                <div key={at} style={{ height: "60vh" }}>
                  <Clover.Pdf iiifContent={each} options={{ request }} />
                </div>
              ),
          )}
        </>
      );
    case "rooted":
      return (
        <Clover.Root
          iiifContent={content}
          request={request}
          canvasId={moved}
          style={{ height: "60vh" }}
        >
          {params.get("body") === "1" && (
            <Clover.Body style={{ height: "30vh" }} />
          )}
          <Part
            of={params.get("part") === "Rendering" ? "canvas" : undefined}
            iiifContent={own}
          />
        </Clover.Root>
      );
    case "compare":
      return <Compare />;
    case "gallery":
      return (
        <Viewer
          iiifContent={content}
          request={request}
          renderers={renderers}
          print={printed}
          template={Templates.Gallery}
          annotationNumbers={numbered}
          panel={params.get("panel") !== "none"}
        />
      );
    case "document":
      return (
        <Viewer
          iiifContent={content}
          request={request}
          renderers={renderers}
          print={printed}
          template={Templates.Document}
          annotationNumbers={numbered}
          panelLayout={panelLayout}
          // Annotations among the pages too, not only in the full viewer (`&annotations=1`).
          defaultAnnotationsShown={
            params.get("annotations") === "1" ? true : undefined
          }
        />
      );
    default:
      return (
        <Viewer
          iiifContent={content}
          request={request}
          renderers={renderers}
          print={printed}
          panelLayout={panelLayout}
          annotationNumbers={numbered}
          header={header}
          panelSections={panelSections}
        />
      );
  }
}

/** Media and controls state, as text, every half second: read off a device's screen. */
function DebugReadout() {
  const [text, setText] = React.useState("");
  React.useEffect(() => {
    // Events, not samples: a tap's controls may come and go between two readings.
    const seen = {
      down: 0,
      target: "-",
      visible: 0,
      types: new Set<string>(),
      clicks: 0,
      clicked: "-",
      media: [] as string[],
    };
    const onClick = (event: MouseEvent) => {
      seen.clicks++;
      const button = (event.target as Element).closest?.("button");
      seen.clicked =
        button?.getAttribute("aria-label") ??
        ((event.target as Element).className?.toString().slice(0, 30) || "-");
    };
    document.addEventListener("click", onClick, true);
    const onMedia = (event: Event) => {
      seen.media = [...seen.media.slice(-3), event.type];
    };
    for (const type of [
      "play",
      "playing",
      "pause",
      "waiting",
      "error",
      "stalled",
    ])
      document.addEventListener(type, onMedia, true);
    const onDown = (event: PointerEvent) => {
      seen.down++;
      seen.types.add(event.pointerType);
      seen.target =
        (event.target as Element).className?.toString().slice(0, 30) || "-";
    };
    document.addEventListener("pointerdown", onDown, true);
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if ((record.target as HTMLElement).dataset.controls === "visible")
          seen.visible++;
      }
    });
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ["data-controls"],
      subtree: true,
    });
    const timer = setInterval(() => {
      const video = document.querySelector("video");
      const canvas = document.querySelector<HTMLElement>(".clover-canvas");
      const transport = document.querySelector(".clover-canvas-transport");
      setText(
        [
          `controls=${canvas?.dataset.controls ?? "-"} status=${canvas?.dataset.status ?? "-"}`,
          `transport=${transport ? getComputedStyle(transport).opacity : "none"}`,
          video
            ? `video ready=${video.readyState} net=${video.networkState} paused=${video.paused} muted=${video.muted} t=${video.currentTime.toFixed(1)} ${video.videoWidth}x${video.videoHeight} err=${video.error?.code ?? "-"} src=${(video.currentSrc || video.src).slice(0, 40)}`
            : "video none",
          `click=${seen.clicks} on ${seen.clicked} · media ${seen.media.join(",") || "-"}`,
          `pointerdown=${seen.down} (${[...seen.types].join(",")}) on ${seen.target} · controls shown ${seen.visible}×`,
          `fullscreenEnabled=${String((document as any).fullscreenEnabled)} webkitEnter=${typeof (video as any)?.webkitEnterFullscreen}`,
        ].join("\n"),
      );
    }, 500);
    return () => {
      clearInterval(timer);
      observer.disconnect();
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("click", onClick, true);
    };
  }, []);
  return (
    <pre
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        zIndex: 99,
        margin: 0,
        padding: 4,
        font: "10px ui-monospace, monospace",
        whiteSpace: "pre-wrap",
        background: "#ffffe0e6",
        pointerEvents: "none",
      }}
    >
      {text}
    </pre>
  );
}

// Which React runs the harness, for the React 19 run to check it really is 19.
document.documentElement.dataset.react = React.version;

/** A tier of Clover's stylesheet (`build/tiers.mjs`), derived from the source as it is. */
function addTier(css: string) {
  const style = document.createElement("style");
  style.textContent = `@layer clover{${css}}`;
  document.head.append(style);
}

async function start() {
  const css = params.get("css");
  if (css === "base" || css === "spacing") {
    const tiers = (await import("virtual:clover-tiers")).default;
    addTier(tiers.base);
    if (css === "spacing") addTier(tiers.spacing);
    await import("maplibre-gl/dist/maplibre-gl.css");
  } else if (css !== "0") {
    await import("../../src/styles/clover.css");
    await import("../../src/templates/templates.css");
    await import("maplibre-gl/dist/maplibre-gl.css");
  }
  setMapWorkerUrl(mapWorkerUrl);
  createRoot(document.getElementById("app")!).render(
    <>
      <Scene />
      {rendered && <button type="button">After the Viewer</button>}
      {params.get("debug") === "1" && <DebugReadout />}
    </>,
  );
}
void start();
