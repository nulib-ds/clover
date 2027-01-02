import { PRESENTING, fit, labelOf } from "docs/lib/compose/fit";
import {
  type Issue,
  type Layout,
  type LayoutNode,
  checkLayout,
  entitled,
  isViewer,
  passagesTitled,
} from "docs/lib/compose/layout";
import { restyle } from "docs/lib/compose/look";
import { addressOf, structureRead } from "docs/lib/compose/read-resource";
import type { Structure } from "docs/lib/compose/structure";
import { asksForWords } from "docs/lib/compose/suggest";

import {
  annotationOf,
  firstWords,
  pageOf,
  placesOf,
} from "../../packages/clover/mcp/src/places";
import type { Asked } from "../../packages/clover/mcp/src/wire";
import { type Call, type Making, type Telling, here } from "./agents-calls";

/**
 * What Clover's MCP server shows for one of AI + MCP's calls (`agents-calls.ts`), as the
 * page draws it (`docs/components/Agents/Result.tsx`): the layout the server's preview
 * draws for the call where the host shows MCP Apps (`preview` in
 * `packages/clover/mcp/src/preview.ts`), made by the engine the server makes it with,
 * step for step, and the look a call asks for, as the server holds it to WCAG's contrast
 * (`look.ts`). `DrawnLayout` spaces it as the server's is, and several side by side are
 * each named by their places (`names`), as the server numbers them (`numbered`). Its
 * titles are at `level`, one below the heading the result sits under (WCAG 1.3.1), as the
 * fitter levels a layout (`fit`'s `level`); at 2 it is the server's own, which
 * `agents-shown.test.ts` holds it to.
 *
 * Every resource is read as the page reads it: a mock of this site's from the site it is
 * on (`here`), so a preview shows it before the docs deploy.
 */
export type Shown =
  | {
      ok: true;
      layout: Layout;
      /** Of several side by side, each view's name, its place among them: "1 / 2". */
      names?: string[];
      look?: Asked;
    }
  | { ok: false; says: string };

/** The Manifest an assistant makes of resources for a conversation, and gives whole. */
export function madeOf({ label, of }: Making, manifests: unknown[]) {
  const record = (value: unknown) => (value ?? {}) as Record<string, unknown>;
  return {
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id: `urn:example:${label.toLowerCase().replace(/\W+/g, "-")}`,
    type: "Manifest",
    label: { en: [label] },
    // Each view the first of its own Manifest, carrying its Manifest's attribution.
    items: manifests.map((manifest, index): Record<string, unknown> => {
      const own = record(manifest);
      const [first] = (own.items ?? []) as unknown[];
      if (!first) throw new Error(`${of[index]} has no views to take.`);
      return {
        ...record(first),
        ...(own.requiredStatement !== undefined && {
          requiredStatement: own.requiredStatement,
        }),
        ...(own.rights !== undefined && { rights: own.rights }),
      };
    }),
  };
}

/**
 * The story an assistant tells across resources for a conversation, and gives whole: the
 * Manifest it makes of them (`madeOf`), each of its parts checked against that Manifest
 * and written as the server writes the conversation's own annotations (`annotationOf`,
 * `pageOf`), on the view it is about, in a page of that view's own, each target that
 * view's id and its region, as a Manifest's own annotations name theirs.
 */
export function toldOf(told: Telling, manifests: unknown[], issues: Issue[]) {
  const made = madeOf(told, manifests);
  const places = placesOf(made);
  const annotated = told.annotations.flatMap(
    (each, index) =>
      annotationOf(each, `told.annotations[${index}]`, places, issues) ?? [],
  );
  const page = pageOf(annotated, { en: [told.label] }, places);
  const written = page.items as Record<string, unknown>[];
  return {
    ...made,
    items: made.items.map((view, index) => {
      const own = written.filter(
        (_, at) => annotated[at].container.id === view.id,
      );
      return own.length === 0
        ? view
        : {
            ...view,
            annotations: [
              {
                id: `${made.id}:${index + 1}`,
                type: "AnnotationPage",
                label: page.label,
                items: own.map((annotation, part) => ({
                  ...annotation,
                  id: `${made.id}:${index + 1}:${part + 1}`,
                })),
              },
            ],
          };
    }),
  };
}

/**
 * The story an assistant tells as one page of annotations across resources' own
 * Manifests, and gives whole: each part checked against the first view of its resource
 * and written as the server writes the conversation's own (`annotationOf`, `pageOf`), its
 * target naming the Manifest that view is part of by the address it was read from, which
 * Clover follows from part to part (`annotationsContent`), under the assistant's label.
 */
export function pagedOf(told: Telling, manifests: unknown[], issues: Issue[]) {
  const id = `urn:example:${told.label.toLowerCase().replace(/\W+/g, "-")}:page`;
  const items = told.annotations.flatMap((each, index) => {
    const at = `page.annotations[${index}]`;
    const json = manifests[each.canvas - 1];
    if (json === undefined) {
      issues.push({
        level: "error",
        at: `${at}.canvas`,
        says: `The story is told across ${manifests.length} resources, so it has no ${each.canvas}.`,
      });
      return [];
    }
    const places = placesOf(json, told.of[each.canvas - 1]);
    const annotated = annotationOf({ ...each, canvas: 1 }, at, places, issues);
    return annotated
      ? (pageOf([annotated], { en: [told.label] }, places).items as Record<
          string,
          unknown
        >[])
      : [];
  });
  return {
    "@context": "http://iiif.io/api/presentation/3/context.json",
    id,
    type: "AnnotationPage",
    label: { en: [told.label] },
    items: items.map((item, index) => ({ ...item, id: `${id}:${index + 1}` })),
  };
}

/**
 * A layout given, its titles a level lower for each `by`: what a conversation's frame
 * titles at 2, a document by itself, under a heading of the page's (WCAG 1.3.1).
 */
function lowered(layout: Layout, by: number): Layout {
  if (!by) return layout;
  const moved = (props: Record<string, unknown>) => {
    const out = { ...props };
    if (typeof out.as === "string" && /^h[1-6]$/.test(out.as))
      out.as = `h${Math.min(6, Number(out.as.slice(1)) + by)}`;
    if (typeof out.headingLevel === "number")
      out.headingLevel = Math.min(6, out.headingLevel + by);
    return out;
  };
  const walk = (nodes: LayoutNode[]): LayoutNode[] =>
    nodes.map((node) => ({
      ...node,
      ...(node.props && { props: moved(node.props) }),
      ...(node.children && { children: walk(node.children) }),
    }));
  return isViewer(layout)
    ? {
        ...layout,
        viewer: {
          ...layout.viewer,
          ...(layout.viewer.props && { props: moved(layout.viewer.props) }),
        },
      }
    : { ...layout, parts: walk(layout.parts) };
}

/**
 * A layout given, with its title a heading, and each of a story's passages' one under it,
 * where the layout gives them no element, as the server titles it (`outlined`,
 * `docs/lib/compose/preview.ts`).
 */
function headed(layout: Layout): Layout {
  if (isViewer(layout)) return layout;
  const parts =
    entitled(layout.parts, 2, layout.root !== false) ?? layout.parts;
  return { ...layout, parts: passagesTitled(parts) ?? parts };
}

/** The fitter's levels, but for the Viewer as the server lays it out when nothing is fitted. */
const leveled = (layout: Layout, level: number): Layout =>
  level !== 2 && isViewer(layout)
    ? {
        ...layout,
        viewer: {
          ...layout.viewer,
          props: { ...layout.viewer.props, headingLevel: level },
        },
      }
    : layout;

export async function shownOf(
  call: Call,
  {
    fetch,
    base,
    level,
  }: { fetch: typeof globalThis.fetch; base: string; level: number },
): Promise<Shown> {
  const read = async (address: string): Promise<unknown> => {
    const response = await fetch(here(address, base));
    if (!response.ok)
      throw new Error(`${address} answered with ${response.status}.`);
    return response.json();
  };
  const fetchHere: typeof globalThis.fetch = (input, init) =>
    fetch(
      here(String(input instanceof Request ? input.url : input), base),
      init,
    );
  const issues: Issue[] = [];
  const wrong = (at: string, says: string) =>
    issues.push({ level: "error", at, says });

  // The resource as the call gives it: an address, or one made for the conversation, whole.
  const made = call.made
    ? madeOf(call.made, await Promise.all(call.made.of.map(read)))
    : call.told
      ? toldOf(call.told, await Promise.all(call.told.of.map(read)), issues)
      : call.page
        ? pagedOf(call.page, await Promise.all(call.page.of.map(read)), issues)
        : undefined;
  if (issues.length)
    return { ok: false, says: issues.map(({ says }) => says).join(" ") };
  const resource = made ? JSON.stringify(made) : call.resource;
  const several = call.resources;
  // The look asked for, with the call or in its layout, held to WCAG's contrast.
  const asked = call.styling ?? call.layout?.styling;
  const look = asked ? restyle(asked, wrong).styling : undefined;
  if (issues.length)
    return { ok: false, says: issues.map(({ says }) => says).join(" ") };
  const show = (layout: Layout): Shown => {
    const { resources } = layout;
    return {
      ok: true,
      // A look goes with the layout, which wears it as it is drawn (`DrawnLayout.tsx`).
      layout: call.styling ? { ...layout, styling: call.styling } : layout,
      ...(resources && {
        names: resources.map((_, at) => `${at + 1} / ${resources.length}`),
      }),
      ...(look && { look }),
    };
  };

  // A layout given is checked, and shows the resource as it is given, fitted to nothing.
  if (call.layout) {
    const checked = checkLayout(call.layout);
    if (!checked.ok || !checked.layout)
      return { ok: false, says: "The layout does not hold." };
    const given = lowered(headed(checked.layout), level - 2);
    return show(resource ? { ...given, resource } : given);
  }

  // An answer is fitted to the annotations made for it, which are beside the Body; a
  // resource presented is in Document.
  const answering = Boolean(call.annotations?.length);
  const alone =
    Boolean(resource) && !call.needs && call.search === undefined && !answering;
  let layout: Layout = leveled(
    { viewer: answering ? {} : { template: PRESENTING } },
    level,
  );

  // A layout fitted to what is asked, to the annotations that answer it, or to what a
  // resource asked for alone is.
  if (
    call.needs ||
    call.search !== undefined ||
    several ||
    alone ||
    answering
  ) {
    const list = several ?? [resource!];
    const jsons = await Promise.all(
      list.map((each) => (made && each === resource ? made : read(each))),
    );
    const structures = await Promise.all(
      jsons.map((json) =>
        structureRead(json, {
          fetch: fetchHere,
          words: asksForWords(call.needs),
        }),
      ),
    );
    if (structures.some((structure) => !structure))
      return { ok: false, says: "A resource has no structure to fit." };
    const result = fit({
      needs: call.needs,
      structures: structures as Structure[],
      places: 0,
      searchQuery: call.search,
      answering,
      annotated: answering,
      level,
    });
    if (!result.ok) return { ok: false, says: result.says };
    layout = several ? { ...result.layout, resources: several } : result.layout;
  }
  const one = resource || layout.resource || "";

  // Annotations made in the conversation lead: their page is the view's content.
  if (call.annotations?.length) {
    const json = made ?? (await read(one));
    const places = placesOf(json, made ? undefined : here(one, base));
    const annotated = call.annotations.flatMap(
      (each, index) =>
        annotationOf(each, `annotations[${index}]`, places, issues) ?? [],
    );
    if (issues.length)
      return { ok: false, says: issues.map(({ says }) => says).join(" ") };
    if (!places.manifest || !(made || addressOf(one) === one))
      return {
        ok: false,
        says: "Annotations lead from a Manifest given by its address.",
      };
    return show({
      ...layout,
      resource: JSON.stringify(
        pageOf(annotated, labelOf(call.title) ?? firstWords(annotated), places),
      ),
    });
  }
  return show(several ? layout : { ...layout, resource: one });
}
