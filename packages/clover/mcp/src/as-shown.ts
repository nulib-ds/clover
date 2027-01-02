import {
  type Issue,
  LAYOUT_FILE,
  NO_WORK,
  layoutGiven,
  type ToolDefinition,
} from "./engine";
import { asRecord } from "./iiif";
import { GOES, type PreviewContext, preview, previewTool } from "./preview";

/*
 * An export asked for as a preview is.
 *
 * Shown a print with Mount Fuji pointed out, and asked how to send it, an assistant calls
 * `clover_export_layout` with what it gave `clover_preview_layout`: the work, and the
 * annotations each as a text at a region. The export takes a layout, so the call was
 * refused, or made again with the annotations left out, and the person was told that no
 * link could have them: of five conversations held on 2026-12-31, four went so. A model
 * that has the layout to copy, as the preview answers with it, does no better: it leaves
 * out the part that is longest to write, which is the person's own.
 *
 * So the server reads such a call as the preview reads it (`preview.ts`), and writes what
 * that shows. It is the server's alone, as that preview is: on a docs page, the engine says
 * where annotations go (`goesInLayout`).
 */

/** What a preview takes, and no layout has. */
const SHOWS = ["needs", "search", "at", "annotations", "compare"];
/** What a layout has, and a preview takes beside one, before its own. */
const ABOUT = ["resource", "resources", "title", "context", "styling"];
/** What a layout is arranged by, and what is kept with it (`numbered`, `site`). */
const ARRANGES = ["viewer", "parts", "root", "numbered"];
/** What an export takes of its own: where it goes, and in what. */
const WRITES = ["formats", "site", "title"];

const isGiven = (value: unknown) => value !== undefined && value !== null;

/** Of what was given, what is among these names, or what is not. */
const among = (
  given: Record<string, unknown>,
  names: readonly string[],
  are = true,
) =>
  Object.fromEntries(
    Object.entries(given).filter(
      ([name, value]) => isGiven(value) && names.includes(name) === are,
    ),
  );

/**
 * The export as this server lists it: the docs' own, which takes a layout, with what a
 * preview takes in its schema too. Told in the preview's words alone that an export keeps
 * annotations, a model read the export's schema, found none there, and told a person that
 * "the export tool can't take annotations" (2026-12-31).
 */
export const takingShown = <Tool extends ToolDefinition>(tool: Tool): Tool => {
  const shown = asRecord(previewTool().inputSchema.properties)!;
  return {
    ...tool,
    inputSchema: {
      ...tool.inputSchema,
      properties: {
        ...asRecord(tool.inputSchema.properties),
        ...Object.fromEntries(
          SHOWS.map((name) => {
            const { type, items } = asRecord(shown[name])!;
            return [
              name,
              {
                type,
                ...(items !== undefined && { items }),
                description:
                  name === "annotations"
                    ? "All those you gave clover_preview_layout, as you gave them, unless your `layout` has them. Left out, the page, the files and the link have none."
                    : "As you gave it to clover_preview_layout, to export what that showed.",
              },
            ];
          }),
        ),
      },
    },
  };
};

/** Said first of an export laid out here: by what, and what a need went without. */
export const AS_SHOWN =
  "Laid out as clover_preview_layout shows what you gave here.";

/**
 * What of a call would be read as nothing: a `layout` or a `root` that is no object, as one
 * given as its JSON's text is, or by its address; and what is both in the layout and beside
 * it. Each came back as a page without it, and no word said so (2026-12-31).
 */
const unreadOf = (
  asked: Record<string, unknown>,
  given: Record<string, unknown>,
): Issue[] => {
  const own = asRecord(asked.layout);
  const wrong = (at: string, says: string): Issue => ({
    level: "error",
    at,
    says,
  });
  return [
    ...(isGiven(asked.layout) && !own
      ? [
          wrong(
            "layout",
            `A layout is an object, such as ${LAYOUT_FILE} holds: give it as JSON, not as text or by its address.`,
          ),
        ]
      : []),
    // With parts of its own, `root: false` is none, which a layout may say.
    ...(isGiven(given.root) &&
    !asRecord(given.root) &&
    !(given.root === false && isGiven(given.parts))
      ? [
          wrong(
            "root",
            "`root` is an object, the Root's props: give it as JSON, not as text.",
          ),
        ]
      : []),
    ...SHOWS.filter((name) => isGiven(own?.[name]) && isGiven(asked[name])).map(
      (name) =>
        wrong(
          name,
          `\`${name}\` is given twice, in \`layout\` and beside it: give all of it once, beside \`layout\`.`,
        ),
    ),
  ];
};

/** An export's call as the engine takes one, or what does not hold in it. */
export type AsShown =
  | { ok: true; input: unknown; notes: Issue[] }
  | { ok: false; says: string; issues?: Issue[] };

/**
 * What an export was asked for, with a layout for the engine to write: the call as it came,
 * where it gives one and no more; else the layout a preview shows for it. What a preview
 * takes is never the engine's to refuse, which says that an export takes nothing else, as
 * this server's own schema has it: with no work to show, that is what is said.
 */
export async function asShown(
  input: unknown,
  context: PreviewContext,
): Promise<AsShown> {
  const asked = asRecord(input) ?? {};
  const given = layoutGiven(asked);
  const isArranged = isGiven(given.viewer) || isGiven(given.parts);
  const isShown = SHOWS.some((name) => isGiven(given[name]));
  const isNamed = isGiven(given.resource) || isGiven(given.resources);
  if (isShown && !isNamed) return { ok: false, says: NO_WORK.says };
  if (!isShown && (isArranged || !isNamed))
    return { ok: true, input, notes: [] };
  const wrong = unreadOf(asked, given);
  if (wrong.length)
    return { ok: false, says: "What to export does not hold.", issues: wrong };

  /*
   * Each where a preview takes it: a layout in `layout`, and the rest beside it, those put
   * in the layout too, as an export reads one given by its name as its fields alone.
   */
  const own = asRecord(asked.layout) ?? {};
  const layout = {
    ...among(own, SHOWS, false),
    ...among(asked, ARRANGES),
    // Whose annotations are the person's own is told by where the layout was for.
    site: own.site ?? asked.site,
  };
  const goes = among(layout, GOES);
  const beside = {
    ...among(own, SHOWS),
    ...among(asked, [...SHOWS, ...ABOUT]),
  };
  const root = asRecord(given.root);
  const shown = await preview(
    isArranged
      ? { ...beside, layout }
      : // A Root's props with nothing in it are the Viewer's.
        root
        ? {
            ...beside,
            layout: {
              ...among(layout, ["root"], false),
              viewer: { props: root },
            },
          }
        : {
            ...among(own, ABOUT),
            ...beside,
            ...(Object.keys(goes).length > 0 && { layout: goes }),
          },
    context,
  );
  if (!shown.ok) return shown;
  const { whole } = shown;
  if ("says" in whole) return { ok: false, says: whole.says };
  const fitted = asRecord(shown.answer.fitted);
  // What a need went without is said with a view of it, and there may have been none.
  const without = [fitted?.unmet, fitted?.unknown].flatMap((needs) =>
    (Array.isArray(needs) ? needs : []).map(({ says }) => String(says)),
  );
  return {
    ok: true,
    input: {
      // What neither takes, the engine says.
      ...among(given, [...SHOWS, ...ABOUT, ...ARRANGES, ...WRITES], false),
      ...among(given, WRITES),
      // With the last number given to an annotation, for the next to go on from.
      layout: { ...among(layout, ["numbered"]), ...whole.layout },
    },
    notes: [
      {
        level: "note",
        at: "layout",
        says: [AS_SHOWN, ...without, ...whole.notes].join(" "),
      },
    ],
  };
}
