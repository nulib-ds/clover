import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import docsMenu from "content/docs/_meta";
import primitivesMenu from "content/docs/primitives/_meta";
import { RESOURCES } from "docs/lib/part-demo-resources";
import {
  type Asked,
  BEYOND,
  CAPABILITIES,
  type Capability,
  GROUPS,
  PROPERTY_WORDS,
} from "./capabilities";
import {
  FILLS,
  type PartInfo,
  VIEW_HEIGHT,
  attributeFor,
  capabilities,
  catalog,
  findPart,
  findTemplate,
  partName,
  reactCall,
  reactProp,
  templateDescriptions,
  templatesOf,
} from "./catalog";
import { PANEL_SECTIONS } from "./suggest";
import { SIZED } from "../live-code";
import { SPECS } from "../../../packages/clover/src/web-components/specs";

/*
 * The catalog reads Clover's specs, menus and sizes, so it grows as Clover does. These
 * tests are what keeps the few tables it holds by hand in step: each fails, saying what
 * to add, when Clover gains a part, a template or a page the tables do not know.
 */

const root = path.resolve(__dirname, "../../..");
const source = (file: string) =>
  readFileSync(path.join(root, "packages/clover/src", file), "utf8");

/** A route's page in `content/`: `/docs/items` is `items.mdx` or `items/index.mdx`. */
const pageExists = (route: string) => {
  const file = path.join(root, "content", route.split("#")[0]);
  return existsSync(`${file}.mdx`) || existsSync(path.join(file, "index.mdx"));
};

type Entry = string | { title?: string; type?: string };
const titleOf = (entry: Entry) =>
  typeof entry === "string" ? entry : (entry.title ?? "");

describe("catalog", () => {
  const { parts, templates, viewer, root: rootProps } = catalog();

  it("has a part for every element but the Viewer and the Root", () => {
    expect(parts.map((part) => part.tag).sort()).toEqual(
      SPECS.map((spec) => spec.tag)
        .filter((tag) => tag !== "clover-viewer" && tag !== "clover-root")
        .sort(),
    );
  });

  it("names each part as its entry point exports it", () => {
    const entries: Record<string, string> = {
      "@nulib/clover": source("parts.ts"),
      "@nulib/clover/map": source("map/index.ts"),
    };
    for (const part of parts) {
      // A new entry point gets its source here.
      expect(entries[part.from], part.from).toBeDefined();
      expect(entries[part.from], `${part.name} from ${part.from}`).toMatch(
        new RegExp(
          `\\b(as )?${part.name}\\b[^;]*from|export \\{[^}]*\\b${part.name}\\b`,
        ),
      );
    }
  });

  it("links each part to a page that exists (a new part without a page of its own goes in DOCUMENTED_ON)", () => {
    for (const part of parts) {
      expect(part.docs, part.name).not.toBe("");
      expect(pageExists(part.docs), `${part.name}: ${part.docs}`).toBe(true);
    }
  });

  it("knows every part the docs' Components and Primitives menus list", () => {
    const listed = [
      ...Object.entries(docsMenu as Record<string, Entry>)
        .filter(([key, entry]) => {
          const at = Object.keys(docsMenu).indexOf(key);
          const components = Object.keys(docsMenu).indexOf("--components");
          const after = Object.keys(docsMenu).findIndex(
            (each, index) => index > components && each.startsWith("--"),
          );
          return (
            at > components &&
            at < after &&
            key !== "primitives" &&
            // The Root a layout's parts go in, never one of them (Mat, 2026-11-01).
            key !== "root" &&
            titleOf(entry)
          );
        })
        .map(([, entry]) => titleOf(entry)),
      ...Object.values(primitivesMenu as Record<string, Entry>).map(titleOf),
    ];
    for (const name of listed) expect(findPart(name), name).toBeDefined();
  });

  it("says what each part handles (a new part gets a line in capabilities.ts)", () => {
    for (const part of parts)
      expect(part.capabilities, part.name).not.toHaveLength(0);
  });

  it("gives each property part the IIIF property it reads", () => {
    expect(findPart("RequiredStatement")?.capabilities).toContain(
      "requiredStatement",
    );
    expect(findPart("PartOf")?.capabilities).toContain("partOf");
    expect(findPart("Label")?.capabilities).toContain("label");
    expect(capabilities().seeAlso.parts).toEqual(["SeeAlso"]);
  });

  it("says where each part only the part around it reads must sit", () => {
    for (const spec of SPECS.filter((each) => each.kind === "config"))
      expect(findPart(partName(spec.tag))?.inside, spec.tag).toBeDefined();
    expect(findPart("Tab")?.inside).toEqual(["Panel"]);
  });

  /*
   * No spec says which parts show what is put in them, so the elements' own source does:
   * those that read their children. A part whose element reads them now goes in HOLDS, or
   * in INSIDE where it reads only its own kind.
   */
  it("says which parts show what a layout puts in them, as their elements read it", () => {
    const at = path.join(root, "packages/clover/src/web-components/elements");
    // One that is its part's own box, and shows nothing of its own, leaves what is in it.
    const boxes = new Set(
      SPECS.filter(({ native }) => native).map(({ tag }) =>
        tag.replace(/^clover-/, ""),
      ),
    );
    const reads = readdirSync(at)
      .filter((file) => /^[a-z-]+\.tsx$/.test(file) && file !== "nodes.tsx")
      .filter((file) => {
        const source = readFileSync(path.join(at, file), "utf8");
        return (
          /\.children\b|<Placed\b|\btextIn\(/.test(source) ||
          (boxes.has(file.replace(/\.tsx$/, "")) &&
            /^  return null;$/m.test(source))
        );
      })
      .map((file) => file.replace(/\.tsx$/, ""));
    // A Tab is read by its Panel's element, and a Split's panes and handles by its own.
    const file = (part: PartInfo) => {
      const name = part.inside?.[0] ?? part.name;
      return name.replace(/\B[A-Z]/g, (letter) => `-${letter}`).toLowerCase();
    };
    const holders = new Set(parts.flatMap((part) => part.inside ?? []));
    expect(
      [
        ...new Set(
          parts
            .filter((part) => part.holds || holders.has(part.name))
            .map(file),
        ),
      ].sort(),
    ).toEqual(reads.sort());
    // What one shows, where it is only some parts, are parts.
    for (const { name, holds } of parts)
      if (Array.isArray(holds))
        for (const each of holds) expect(findPart(each), name).toBeDefined();
    // One whose React part takes one child takes one element, and throws at several or none.
    const src = path.join(root, "packages/clover/src");
    const takesOne = (readdirSync(src, { recursive: true }) as string[])
      .filter((file) => /(?<!\.test)\.tsx$/.test(file))
      .filter((file) =>
        readFileSync(path.join(src, file), "utf8").includes("Children.only("),
      )
      .map((file) => path.basename(file, ".tsx"));
    expect(
      parts
        .filter((part) => part.holds === "one element")
        .map((part) => part.name)
        .sort(),
    ).toEqual(takesOne.sort());
    expect(findPart("Body")?.holds).toEqual(["PanelToggle"]);
    expect(findPart("Label")?.holds).toBeUndefined();
  });

  it("reads each prop from its element's spec", () => {
    const items = findPart("Items")!;
    expect(items.jsx).toBe("Clover.Items");
    expect(items.props.find((prop) => prop.prop === "layout")).toMatchObject({
      attribute: "layout",
      type: ["slider", "list", "grid", "masonry", "pager"],
      default: "slider",
    });
    expect(items.codeProps).toContain("renderItem");
    expect(findPart("Map")).toMatchObject({
      jsx: "Clover.Map",
      from: "@nulib/clover",
    });
    expect(rootProps.map((prop) => prop.prop)).toContain("iiifContent");
  });

  it("reads what only code gives a part, a callback with the event its element sends", () => {
    const { rootCode, viewerCode, describes } = catalog();
    const items = findPart("Items")!;
    expect(items.code.map((each) => each.prop)).toEqual(items.codeProps);
    expect(items.code.find((each) => each.prop === "renderItem")).toEqual({
      prop: "renderItem",
      type: expect.any(String),
      description: expect.stringMatching(/\w/),
    });
    // Every part's, the Root's and the Viewer's: each said, each event an element's own.
    for (const [name, code] of [
      ...parts.map((part) => [part.name, part.code] as const),
      ["Root", rootCode] as const,
      ["Viewer", viewerCode] as const,
    ])
      for (const each of code) {
        expect(each.description, `${name}'s ${each.prop}`).toMatch(/\w/);
        if (each.event) {
          expect(each.event, `${name}'s ${each.prop}`).toMatch(
            /^clover-[a-z-]+$/,
          );
          expect(each.prop, `${name}'s ${each.event}`).toMatch(/^on[A-Z]/);
        }
      }
    expect(rootCode.map((each) => each.prop)).toEqual(
      expect.arrayContaining(["request", "renderers", "onCanvasChange"]),
    );
    expect(rootCode.find((each) => each.prop === "onCanvasChange")?.event).toBe(
      "clover-canvas-change",
    );
    expect(viewerCode.map((each) => each.prop)).toEqual(
      expect.arrayContaining(["request", "onContentStateChange"]),
    );
    expect(describes.root).toMatch(/\w/);
    expect(describes.viewer).toMatch(/^Clover's Viewer/);
  });

  /*
   * Where each element's part declares its callbacks, in the package's source, and beside
   * them the props a callback tells its page of. A new element with an event gets its
   * part's here.
   */
  const DECLARED_IN: Record<string, string> = {
    "clover-viewer": "components/Root/Root.tsx",
    "clover-root": "components/Root/Root.tsx",
    "clover-body": "components/Canvas/Canvas.types.ts",
    "clover-canvas": "components/Canvas/Canvas.types.ts",
    "clover-timeline": "components/Canvas/Canvas.types.ts",
    "clover-scene": "components/Scene/SceneView.tsx",
    "clover-pdf": "components/Pdf/PdfView.tsx",
    "clover-items": "components/Items/Items.tsx",
    "clover-collection-select":
      "components/CollectionSelect/CollectionSelect.tsx",
    "clover-map": "components/Map/MapView.tsx",
    "clover-panel": "components/Panel/Panel.tsx",
    "clover-panel-toggle": "components/Panel/PanelToggle.tsx",
    "clover-inset": "ui/Inset.tsx",
  };

  it("says what React's callback is given, as its part's own props declare it", () => {
    /** A callback's parameters, by name, as its type declares them: `(item: …, event: …) =>`. */
    const declared = (file: string, prop: string) => {
      const found = source(file).match(
        new RegExp(`\\b${prop}\\??:\\s*\\(([^)]*)\\)\\s*=>`),
      );
      if (!found) return undefined;
      // Commas inside a parameter's own type (`{ id: string; … }`, `Record<a, b>`) aside.
      const names: string[] = [];
      let depth = 0;
      let each = "";
      for (const letter of `${found[1]},`) {
        if ("{<[".includes(letter)) depth++;
        if ("}>]".includes(letter)) depth--;
        if (letter === "," && !depth) {
          if (each.trim()) names.push(each.trim().split(/[?:]/)[0]);
          each = "";
        } else each += letter;
      }
      return names;
    };
    const { rootCode, viewerCode } = catalog();
    const codeOf = (tag: string) =>
      tag === "clover-root"
        ? rootCode
        : tag === "clover-viewer"
          ? viewerCode
          : findPart(partName(tag))!.code;
    let callbacks = 0;
    for (const spec of SPECS)
      for (const [event, { prop, detail }] of Object.entries(
        spec.events ?? {},
      )) {
        callbacks++;
        const which = `${spec.tag}'s ${prop}`;
        const { react } = codeOf(spec.tag).find(
          (each) => each.event === event,
        )!;
        expect(react, which).toBeDefined();
        expect(
          DECLARED_IN[spec.tag],
          `${spec.tag}: where its part declares its callbacks`,
        ).toBeDefined();
        const names = declared(DECLARED_IN[spec.tag], prop);
        const call = react!.match(/^(on[A-Z]\w*)\(([\w, ]*)\)$/);
        if (!call) {
          // A sentence: React has no such callback (`IN_REACT`), and its part declares none.
          expect(react, which).toMatch(/^[A-Z].*\.$/);
          expect(
            names,
            `${which}: its part declares it now, so its line in IN_REACT goes`,
          ).toBeUndefined();
          continue;
        }
        const given = call[2] ? call[2].split(", ") : [];
        expect(call[1], which).toBe(prop);
        expect(
          names,
          `${which}: ${DECLARED_IN[spec.tag]} declares no such callback (IN_REACT says what React has instead)`,
        ).toBeDefined();
        // As many as its part hands it: one more (an event to cancel) is said in IN_REACT.
        expect(
          given.length,
          `${which}: React's is handed (${names!.join(", ")}), so IN_REACT says its call`,
        ).toBe(names!.length);
        // By its event's names, or, said by hand, the part's own.
        if (react !== reactCall(prop, detail))
          expect(given, which).toEqual(names);
      }
    expect(callbacks).toBeGreaterThan(20);
    expect(
      findPart("Body")!.code.find((each) => each.prop === "onReady")?.react,
    ).toBe("onReady(handle)");
    expect(
      findPart("Items")!.code.find((each) => each.prop === "onSelect")?.react,
    ).toBe("onSelect(item, event)");
    expect(rootCode.find((each) => each.prop === "onStatusChange")?.react).toBe(
      "onStatusChange(status, error)",
    );
    expect(findPart("Inset")!.code.find((each) => each.event)?.react).toBe(
      "onExpand()",
    );
    // A property is no callback.
    for (const each of rootCode)
      if (!each.event) expect(each, each.prop).not.toHaveProperty("react");
  });

  it("finds a part by any name its code gives it", () => {
    expect(findPart("Clover.SeeAlso")?.tag).toBe("clover-see-also");
    expect(findPart("clover-split-pane")?.name).toBe("SplitPane");
    expect(findPart("Nothing")).toBeUndefined();
  });

  it("reads the templates from the Viewer's spec, each with its own props", () => {
    expect(templates.map((template) => template.name)).toEqual([
      "Default",
      "Document",
      "Gallery",
    ]);
    for (const template of templates) {
      expect(template.description, template.name).not.toBe("");
      expect(template.loads, template.name).toBeDefined();
    }
    expect(findTemplate("gallery")?.props.map((prop) => prop.prop)).toEqual([
      "items",
      // Its lightbox's information panel, the pane Default's and Document's is.
      "panel",
      "download",
      "languages",
      "interfaceLanguages",
      "defaultPanelOpen",
      "panelLayout",
      "panelSections",
      "partOfCollection",
      "panelLabels",
      "storageKey",
      // Its lightbox's panel sliding in and out as its toggle opens and shuts it.
      "animatePanes",
      // Its lightbox's Body's, when the view's controls wait behind More.
      "collapseControls",
      // Its lightbox's Body's controls, some left out (Mat, 2026-12-17: "Yes, add it").
      "controls",
      "size",
      "height",
      "gap",
      "secondary",
      "summary",
      "lightboxItems",
      "lightboxBackgroundColor",
    ]);
    expect(findTemplate("Document")?.props.map((prop) => prop.prop)).toContain(
      "defaultSidebarOpen",
    );
    // The Viewer's own: every template reads them.
    expect(viewer.map((prop) => prop.prop)).toContain("headingLevel");
    expect(viewer.map((prop) => prop.prop)).not.toContain("size");
  });

  it("reads a template prop's templates from its description, and only templates", () => {
    const names = ["Default", "Document", "Gallery"];
    expect(templatesOf("Default and Document: whether …", names)).toEqual([
      "Default",
      "Document",
    ]);
    expect(templatesOf("Gallery: the size of a cell.", names)).toEqual([
      "Gallery",
    ]);
    expect(templatesOf("Alone: the header's title.", names)).toBeUndefined();
    expect(templatesOf("The title's level.", names)).toBeUndefined();
    expect(
      templateDescriptions("Default (a), Document (b) or Gallery (c).", names),
    ).toEqual({ Default: "a", Document: "b", Gallery: "c" });
  });

  it("finds the attribute an element reads a prop from", () => {
    expect(attributeFor("clover-items", "headingLevel")).toBe("heading-level");
    expect(attributeFor("clover-root", "defaultCanvasId")).toBe("canvas-id");
    expect(attributeFor("clover-items", "nothing")).toBeUndefined();
  });

  it("names a prop as React's code writes it: its part's `defaultX`, where the part declares one beside it", () => {
    const defaultOf = (prop: string) =>
      `default${prop[0].toUpperCase()}${prop.slice(1)}`;
    /*
     * A part that declares `x` and `defaultX` holds `x` as given, for as long as its page
     * hands it each change, and opens on `defaultX`, holding the rest itself. A layout has
     * no callbacks, so React's code writes the second (`OPENS_AT`, `catalog.ts`). Such a
     * part tells its page of the change by a callback, so its element has an event, and
     * its source is in `DECLARED_IN`.
     */
    const opens: string[] = [];
    for (const spec of SPECS) {
      const file = DECLARED_IN[spec.tag];
      const declares = (prop: string) =>
        file !== undefined &&
        new RegExp(`^\\s*${prop}\\??:`, "m").test(source(file));
      for (const { prop } of Object.values(spec.attributes)) {
        const both = declares(prop) && declares(defaultOf(prop));
        expect(
          reactProp(spec.tag, prop),
          both
            ? `${spec.tag}'s ${prop}: its part declares \`${defaultOf(prop)}\` beside it, so React's code writes that. Add it to OPENS_AT.`
            : `${spec.tag}'s ${prop}: its part declares no \`${defaultOf(prop)}\` beside it, so its line in OPENS_AT goes.`,
        ).toBe(both ? defaultOf(prop) : prop);
        if (both) opens.push(`${partName(spec.tag)}.${prop}`);
      }
    }
    expect(opens).toEqual(["Root.canvasId", "Root.manifestId", "Panel.value"]);
    // The element's attribute is the same either way, as the docs turn React into HTML.
    expect(
      attributeFor("clover-panel", reactProp("clover-panel", "value")),
    ).toBe("value");
    // A `value` that is what a part shows or is named by stays, as does any other prop.
    expect(reactProp("clover-tab", "value")).toBe("value");
    expect(reactProp("clover-rights", "value")).toBe("value");
    expect(reactProp("clover-root", "searchQuery")).toBe("searchQuery");
    expect(reactProp("clover-viewer", "defaultCanvasId")).toBe(
      "defaultCanvasId",
    );
  });

  it("names each such prop as React's code writes it, and no other", () => {
    const named = (props: { prop: string; react?: string }[]) =>
      props.filter((each) => each.react).map((each) => [each.prop, each.react]);
    expect(named(findPart("Panel")!.props)).toEqual([
      ["value", "defaultValue"],
    ]);
    expect(named(catalog().root)).toEqual([
      ["canvasId", "defaultCanvasId"],
      ["manifestId", "defaultManifestId"],
    ]);
    expect(named(findPart("Tab")!.props)).toEqual([]);
    expect(named(catalog().viewer)).toEqual([]);
  });
});

describe("capabilities", () => {
  const all = Object.entries(CAPABILITIES) as [string, Capability][];

  it("names only parts Clover has, and samples the docs have", () => {
    for (const [name, capability] of all) {
      for (const part of capability.parts)
        expect(findPart(part), `${name}: ${part}`).toBeDefined();
      if (capability.resource)
        expect(RESOURCES, name).toHaveProperty(capability.resource);
    }
  });

  it("says each in a sentence, and by lowercase words, each said outright or in passing", () => {
    for (const [name, capability] of all) {
      expect(capability.says, name).toMatch(/^[A-Z0-9].*\.$/);
      const words = [
        ...(capability.words ?? []),
        ...(capability.passing ?? []),
      ];
      for (const word of words)
        expect(word, `${name}: "${word}"`).toBe(word.toLowerCase());
      expect(
        words.length,
        `${name}: a word is in \`words\` or in \`passing\`, once`,
      ).toBe(new Set(words).size);
    }
    // Outright for one thing and in passing for another, a word would be read as both.
    const outright = new Set(all.flatMap(([, each]) => each.words ?? []));
    expect(
      all
        .flatMap(([, each]) => each.passing ?? [])
        .filter((word) => outright.has(word)),
    ).toEqual([]);
  });

  /** Who has a word, in `words` or `passing`, of the capabilities and the properties. */
  const whoSays = (word: string) =>
    Object.entries(capabilities())
      .filter(
        ([, each]) =>
          each.words?.includes(word) || each.passing?.includes(word),
      )
      .map(([name]) => name);

  it("gives a property's everyday words to the part that reads it, and each word once", () => {
    for (const [property, asked] of Object.entries(PROPERTY_WORDS)) {
      expect(
        capabilities()[property],
        `${property}: no property part reads it`,
      ).toMatchObject(asked);
      // A word another capability has would be read as that one, whichever came first.
      for (const word of [...(asked.words ?? []), ...(asked.passing ?? [])])
        expect(whoSays(word), `"${word}"`).toEqual([property]);
    }
  });

  it("says what Clover has nothing for in sentences, by words no capability has", () => {
    for (const [name, { says, words }] of Object.entries(BEYOND)) {
      expect(says, name).toMatch(/^Clover .*\. .*\.$/);
      for (const word of words) expect(whoSays(word), `"${word}"`).toEqual([]);
    }
  });

  it("gives each group what an agent is told of first: a capability or more, each with a sample to show it on, or what the page does for it", () => {
    for (const group of Object.keys(GROUPS)) {
      const grouped = all.filter(
        ([, capability]) => capability.group === group,
      );
      expect(
        grouped.length,
        `${group}: a group in GROUPS has a capability in capabilities.ts`,
      ).toBeGreaterThan(0);
      for (const [name, capability] of grouped)
        expect(
          capability.resource ?? capability.page,
          `${name}: a ${group} capability has a sample, so a preview shows it, or says what the page does for it (\`page\`)`,
        ).toBeDefined();
    }
    for (const [name, capability] of all)
      if (capability.group)
        expect(GROUPS, name).toHaveProperty(capability.group);
    // The formats Clover shows: images, video, sound, 3D models, PDFs and text.
    expect(
      all
        .filter(([, capability]) => capability.group === "modality")
        .map(([name]) => name),
    ).toEqual(["image", "video", "audio", "3d", "pdf", "text"]);
  });

  it("names, for what only code gives a capability's parts, props those parts have", () => {
    const coded = all.filter(([, capability]) => capability.code);
    expect(coded.map(([name]) => name)).toEqual(
      expect.arrayContaining(["discovery", "sync"]),
    );
    for (const [name, capability] of coded)
      for (const [part, props] of Object.entries(capability.code!)) {
        expect(
          capability.parts,
          `${name}: ${part} is one of its parts`,
        ).toContain(part);
        const has = findPart(part)?.code.map((each) => each.prop) ?? [];
        for (const prop of props)
          expect(
            has,
            `${name}: ${part} has no \`${prop}\` that only code gives it (its element's spec)`,
          ).toContain(prop);
      }
  });

  it("gives the Root, for a capability, props the Root and the Viewer both take", () => {
    const rooted = all.filter(([, capability]) => capability.root);
    expect(rooted.map(([name]) => name)).toContain("annotationNumbers");
    for (const [name, capability] of rooted)
      for (const prop of Object.keys(capability.root!)) {
        const { root, viewer } = catalog();
        for (const infos of [root, viewer])
          expect(
            infos.map((info) => info.prop),
            `${name}: \`${prop}\` is a prop of the Root's and the Viewer's specs`,
          ).toContain(prop);
      }
  });

  it("rules on what else a need says by lowercase words, each in one list of its rule", () => {
    const ruled: (readonly [string, Asked])[] = [
      ...Object.entries(capabilities()),
      ...Object.entries(BEYOND),
    ];
    expect(ruled.filter(([, each]) => each.together).length).toBeGreaterThan(9);
    for (const [name, { together }] of ruled)
      for (const rule of together ?? []) {
        // With no more to go by, what it says is a word of its own (`words`).
        expect(
          rule.with ?? rule.without,
          `${name}: a rule has \`with\` or \`without\``,
        ).toBeDefined();
        const every = [
          ...rule.say,
          ...(rule.with ?? []),
          ...(rule.without ?? []),
        ];
        expect(rule.say.length, name).toBeGreaterThan(0);
        expect(new Set(every).size, `${name}: ${rule.say[0]}`).toBe(
          every.length,
        );
        for (const word of every)
          expect(word, `${name}: "${word}"`).toMatch(/^[a-z']+( [a-z']+)*$/);
      }
  });

  it("shows a second sample beside the first only by addresses of their own, never a mock's path", () => {
    const beside = all.filter(([, capability]) => capability.beside);
    expect(beside.map(([name]) => name)).toContain("compare");
    for (const [name, capability] of beside) {
      expect(capability.resource, name).toBeDefined();
      for (const sample of [capability.resource!, capability.beside!]) {
        expect(RESOURCES, name).toHaveProperty(sample);
        expect(RESOURCES[sample], `${name}: ${sample}`).toMatch(/^https:\/\//);
      }
      expect(capability.beside, name).not.toBe(capability.resource);
    }
  });

  it("names the sections a Panel shows by itself as the package lists them", () => {
    // `PanelSection`'s words, in the order a Panel draws them.
    const words = [
      ...source("components/Panel/sections.ts")
        .match(/export type PanelSection =([^;]+);/)![1]
        .matchAll(/"([a-z]+)"/g),
    ].map((match) => match[1]);
    expect(words).toContain("about");
    // Each that is a part, but the Map, which a page names to have (`sections`).
    expect([...PANEL_SECTIONS]).toEqual(
      words
        .filter((word) => word !== "map")
        .map((word) => `${word[0].toUpperCase()}${word.slice(1)}`)
        .filter((name) => findPart(name)),
    );
  });

  it("knows the views that fill what they are in, from their elements' own styles", () => {
    const base = source("web-components/base.ts");
    const [, names, height] =
      /:is\(([^)]*clover-canvas[^)]*)\):not\(\[hidden\]\)\{display:block;height:([^}]+)\}/.exec(
        base,
      )!;
    // The Body has that height in React too: it is a box of its own.
    expect(names.split(",").map(partName).sort()).toEqual(
      ["Body", ...FILLS].sort(),
    );
    // As the code writer has them, which loads none of this on a docs page.
    expect([...SIZED].map(partName).sort()).toEqual([...FILLS].sort());
    expect(height.replace(",", ", ")).toBe(VIEW_HEIGHT);
  });
});
