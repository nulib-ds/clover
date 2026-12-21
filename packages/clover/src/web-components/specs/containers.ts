import type { ElementDocs, ElementSpec } from "../spec";

/*
 * The containers: the information panel and its tabs, the toggle that shows and hides it,
 * and the Split, its panes and the handles between them. The Split's three are the boxes
 * themselves (`native`): its logic runs on the elements, as each one's siblings and
 * children, which a box of Clover's between them would part.
 */

export const panel: ElementSpec = {
  tag: "clover-panel",
  kind: "part",
  needsRoot: true,
  attributes: {
    layout: { prop: "layout", type: ["tabs", "accordion"] },
    value: { prop: "value", type: "string" },
    "heading-level": { prop: "headingLevel", type: "number", min: 1 },
    download: { prop: "download", type: "boolean" },
    languages: { prop: "languages", type: "boolean" },
    "interface-languages": { prop: "interfaceLanguages", type: "boolean" },
    sections: { prop: "sections", type: "data" },
    "part-of-collection": { prop: "partOfCollection", type: "boolean" },
    labels: { prop: "labels", type: "data" },
    closable: { prop: "closable", type: "boolean" },
    "close-on-escape": { prop: "closeOnEscape", type: "boolean" },
    as: { prop: "as", type: ["aside", "div"] },
  },
  events: {
    "clover-value-change": { prop: "onValueChange", detail: ["value"] },
    "clover-close": { prop: "onClose", detail: [], cancelable: true },
  },
};
export const panelDocs: ElementDocs = {
  name: "CloverPanelElement",
  description:
    "The information panel of the clover-root it is in, in tabs or stacked boxes: the sections Clover has data for (About, Contents, Search, the Transcript, Annotations, the Collection, and a Map where sections names it), or its clover-tab children, in their order.",
  attributes: {
    layout: {
      description:
        "A row of tabs, one section shown at a time, or the sections stacked as boxes, each opened by its heading.",
      default: "tabs",
    },
    value: {
      description:
        "The tab shown first, by its value; changed later, it shows that tab. A search started outside its Search section opens that one, ahead of it. The first, by default.",
    },
    "heading-level": {
      description:
        "The level of the boxes' headings (accordion), one under the heading the panel sits beneath; its sections' own headings go a level below.",
      default: "3",
    },
    download: {
      description:
        'About\'s heading offers the downloads, by a Download button that lists them; "false" leaves them out.',
      default: "true",
    },
    languages: {
      description:
        'Where what the resource says of itself comes in several languages, About\'s heading offers them, and the whole clover-root reads in the one chosen. "false" leaves the choice out.',
      default: "true",
    },
    "interface-languages": {
      description:
        "About's language toggle also offers Clover's interface languages (its control labels, section titles and announcements) that the resource has none of: the visitor's and the site's, where they differ, one choice for the whole page. \"false\" leaves them out.",
      default: "true",
    },
    sections: {
      description:
        'Which of the default sections it may have, as a JSON array: ["contents","search","transcript","annotations"] leaves out About and the rest; "map" gives the map a section of its own, whose georeferenced images Annotations lists otherwise. Each still shows only where the resource has data for it, and the panel draws nothing where none of them does. Its clover-tab children win over it.',
      default: "every section but the map",
    },
    "part-of-collection": {
      description:
        "The Collection section for the Collection the Manifest is partOf: opened, it fetches the Collection and lists its members. By default only a Collection the clover-root was reached through has the section; About names the one the Manifest is part of either way, as Part of, a link that fetches nothing.",
      default: "false",
    },
    labels: {
      description:
        'What a default section\'s tab or heading says, in place of its word in Clover\'s interface language, as JSON by the section\'s value: {"annotations": "Chapters"}, or {"annotations": {"en": "Chapters", "de": "Kapitel"}} to say it in several, read in the language Clover speaks and marked with it where that is not the page\'s.',
    },
    closable: {
      description:
        "A close button in the panel. Closing hands focus back to the control that opens it and hides what that control shows (or the panel itself).",
      default: "false",
    },
    "close-on-escape": {
      description:
        "For a panel over the page: Escape inside it closes it too, and its close button sits at its inner edge.",
      default: "false",
    },
    as: {
      description: "The element to draw: a complementary landmark, or a box.",
      default: "aside",
    },
  },
  events: {
    "clover-value-change": {
      detail: "{ value: string }",
      description: "A tab was chosen, or a box opened.",
    },
    "clover-close": {
      detail: "Record<string, never>",
      description:
        "Its close button was pressed. Cancel it (preventDefault) to keep the panel shown.",
    },
  },
};

export const tab: ElementSpec = {
  tag: "clover-tab",
  kind: "config",
  attributes: {
    value: { prop: "value", type: "string" },
    label: { prop: "label", type: "string" },
  },
  slots: ["label"],
};
export const tabDocs: ElementDocs = {
  name: "CloverTabElement",
  description:
    "One tab of the clover-panel it is in: its label, and what it holds, which the panel shows in its section, moved there when the section first opens. It draws nothing itself.",
  attributes: {
    value: {
      description: "What the tab is called by, for the panel's value.",
    },
    label: { description: "What the tab says." },
  },
  slots: {
    label: {
      description:
        "Markup for what the tab says, instead of the label attribute: shown as a copy, so give it no ids.",
    },
  },
};

export const panelToggle: ElementSpec = {
  tag: "clover-panel-toggle",
  kind: "part",
  attributes: {
    controls: { prop: "controls", type: "string" },
    side: { prop: "side", type: ["start", "end"] },
    label: { prop: "label", type: "string" },
  },
  events: {
    "clover-open-change": {
      prop: "onOpenChange",
      detail: ["open"],
      cancelable: true,
    },
  },
};
export const panelToggleDocs: ElementDocs = {
  name: "CloverPanelToggleElement",
  description:
    "A button that shows and hides an element, the information panel's or any, by its id: open while it is not hidden. In a clover-body, it is one of the Body's controls; elsewhere, a button where it is. Where it names a clover-split-pane, or what one holds, it is that pane's toggle: its clover-split draws none of its own for the pane, and while the split floats the pane over the others, the toggle opens it there and puts it away.",
  attributes: {
    controls: {
      description: "The id of what it shows and hides.",
    },
    side: {
      description:
        "The side of the Body the panel is on: end (the default) or start. Among the Body's controls it keeps that side's top corner, and its glyph draws the panel there.",
    },
    label: {
      description:
        'Its name, where it shows something other than the information panel ("Pages"). Clover\'s "More information", by default.',
    },
  },
  events: {
    "clover-open-change": {
      detail: "{ open: boolean }",
      description:
        "It was pressed, to show (open) or hide what it controls. Cancel it (preventDefault) to leave that as it is. Sent too, with nothing to cancel, as a pane it names, floating over the others of its clover-split, is put away by Escape, its close button or a press beside it.",
    },
  },
};

export const split: ElementSpec = {
  tag: "clover-split",
  kind: "part",
  native: true,
  attributes: {
    "storage-key": { prop: "storageKey", type: "string" },
    "animate-panes": { prop: "animatePanes", type: "boolean" },
  },
};
export const splitDocs: ElementDocs = {
  name: "CloverSplitElement",
  description:
    "Panes side by side, its clover-split-pane children, divided by clover-split-handle bars that share the width, dragged, clicked or moved by keyboard; a pane with a toggle, dragged on past half its narrowest, shuts as its toggle shuts it, and its toggle slides it in and out the same way. Where the panes do not fit side by side, on the split's own width, its side panes float over the others, each from its own edge, shut until a toggle opens it (a clover-split-pane's float); the panes left in the row share its width. It never stacks its panes, and leaves none without room or without a toggle.",
  attributes: {
    "storage-key": {
      description:
        "Remember the sizes chosen in localStorage under this key, so the layout opens at them next time.",
    },
    "animate-panes": {
      description:
        'Slide a pane beside the others in and out as its toggle opens and shuts it, as a drag on past its narrowest slides it out; "false" shows and hides it at once. Where reduced motion is asked for, it always does.',
      default: "true",
    },
  },
};

export const splitPane: ElementSpec = {
  tag: "clover-split-pane",
  kind: "part",
  native: true,
  attributes: {
    size: { prop: "size", type: "string" },
    min: { prop: "min", type: "string" },
    max: { prop: "max", type: "string" },
    name: { prop: "name", type: "string" },
    float: { prop: "float", type: "string" },
    label: { prop: "label", type: "string" },
  },
};
export const splitPaneDocs: ElementDocs = {
  name: "CloverSplitPaneElement",
  description:
    "One side of a clover-split. One pane beside each handle has a size; the other takes the width that is left.",
  attributes: {
    size: {
      description:
        "Its width to start with: pixels, or a length in px, rem or % of the split.",
    },
    min: {
      description:
        "The narrowest it may be, beside the others and under a handle.",
    },
    max: { description: "The widest a handle may make it." },
    name: {
      description:
        "The name its size is remembered under (with the split's storage-key). Its place among the panes, by default.",
    },
    float: {
      description:
        'Whether it floats over the split\'s other panes, from its own edge, shut until its toggle opens it: present or "auto", where the panes do not fit side by side; a width ("48rem", "768"), while the split is narrower than that; "always", at every width; "false" or "never", so it stays in the row. Its toggle is a clover-panel-toggle that names it, else one the split draws: among the controls of a clover-body in the row, or along its own top.',
      default:
        "auto for a pane with a size, or one that holds a clover-panel; never for any other, and for the pane that holds a clover-body",
    },
    label: {
      description:
        'What it is, for the name of the toggle the split draws for it while it floats ("Pages"). Clover\'s "More information", by default.',
    },
  },
};

export const splitHandle: ElementSpec = {
  tag: "clover-split-handle",
  kind: "part",
  native: true,
  attributes: {},
};
export const splitHandleDocs: ElementDocs = {
  name: "CloverSplitHandleElement",
  description:
    "The bar between two clover-split-panes, a focusable separator with a grip at its middle: drag it; click or tap it to step the pane through its narrowest, own and widest widths; or move it with the arrow keys, Home and End. Dragged on past the pane's narrowest, a pane with a toggle (a clover-panel-toggle that names it) slides out of the way, its contents fading, and past half its narrowest shuts as the toggle shuts it; let go short of that, it springs back. Named Resize panels, or by its aria-label. Not shown, and out of the tab order, where it has nothing to move: beside a pane that is hidden or floats over the others, or one with no room to resize.",
  attributes: {},
};
