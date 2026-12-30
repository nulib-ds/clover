---
name: composing-clover-layouts
description: Arrange a IIIF work and what is said of it so that a page reads at a glance, with the picture first, one title, the record or a list beside it, works side by side, and the credit always shown. Use it before making a page, an exhibit, a slide, a label, a comparison or any other layout with Clover.
---

# Compose a Clover layout

A good layout answers three questions before anyone reads a word: what is this, what belongs to it, and where do I look first? You choose the parts and their order. Clover spaces them, sizes the titles and sets a record in rows.

## Decide whether to compose at all

- **To show a work, or a few, give no layout.** Call `clover_preview_layout` with the `resource`, or two to four `resources`, and `needs` in the person's own words: "its details", "captions", "compare". Clover fits a layout to them. Give `needs` or a `layout`, never both.
- **To read, look closely or browse, use the Viewer.** `{ "viewer": { "template": "Document" } }` is for a long work, `Default` for looking into one, and `Gallery` for a Collection or a set.
- **Compose when the person asks for an arrangement:** a label under a picture, the record beside it, a page for their site. For a story in several pieces, ask `clover_suggest_layout` for "storytelling", which has a skill of its own.

## Put the parts in order

1. `Label`, once and first, over everything else, a `Split` too: in the second pane, a phone hides it. It is the page's one large thing.
2. `Summary`, where a sentence or two under the title helps.
3. `Body`, the view. It takes the most room.
4. `Items` under the Body, where the work has more than one Canvas. Without it, no one can reach the second page. Its `layout` as `pager` is one row tall.
5. `Metadata`, the work's facts.
6. `RequiredStatement`, the credit, always and whole: IIIF requires it. A `Panel` with no `sections` named has it in its About. `Rights` and `Homepage` follow it.

A museum's label turns this around, the picture first and a small title, date and credit under it. Give the `Label` there an `as` of `h3`, and keep the label to a few lines.

## Set what is long beside the view

A record or a list under the picture takes the picture out of sight as you read. A `Split` sets the two side by side, and each scrolls by itself:

```json
{
  "parts": [
    { "part": "Label", "props": { "as": "h1" } },
    {
      "part": "Split",
      "children": [
        {
          "part": "SplitPane",
          "children": [
            {
              "part": "Body",
              "children": [
                {
                  "part": "PanelToggle",
                  "props": { "controls": "details", "label": "Details" }
                }
              ]
            },
            { "part": "Items", "props": { "layout": "pager" } }
          ]
        },
        { "part": "SplitHandle" },
        {
          "part": "SplitPane",
          "props": {
            "id": "details",
            "size": "38.2%",
            "min": "14rem",
            "max": "24rem"
          },
          "children": [
            { "part": "Summary" },
            { "part": "Metadata" },
            { "part": "RequiredStatement" },
            { "part": "Rights" }
          ]
        }
      ]
    }
  ]
}
```

Give a `size` to the second pane alone, so the picture keeps the larger share. The `PanelToggle` is a button over the picture that shows and hides the pane whose `id` it `controls`. On a phone, where the two do not fit, the pane waits behind it. `Annotations`, `Contents`, `Search` or `Transcript` goes there in the same way, and two or more of them in one `Panel`, named in its `sections`.

**A page beside its own words** is the one time the two are equals, as they are read together, line by line. Give the second pane `"size": "50%"`, `"min": "16rem"` and `"max": "40rem"`. It holds the `Transcript` where the page has a text file or OCR, and `Annotations` where a transcription or translation of it is annotated. By the preview's `needs`, "a book with its transcript side by side", Clover picks the right one.

## Choose the facts

A whole record suits a page for study. A slide, a label or a comparison wants only what was asked for, three or four facts at the most. `Metadata` shows them all, so give it the ones you chose as its `value`, in the record's own words, which you have once a preview has answered: show the work, then show it again.

```json
{
  "part": "Metadata",
  "props": {
    "value": [{ "label": { "en": ["Date"] }, "value": { "en": ["1830–33"] } }]
  }
}
```

Facts given so are a copy, and do not change with the record. Say so for a page that will stay online.

## Set works side by side

Give two to four `resources` and the parts once. Each work gets its own title, picture and facts, and the pictures start on one line:

```json
{
  "resources": [
    "https://example.org/great-wave/manifest.json",
    "https://example.org/fine-wind/manifest.json"
  ],
  "parts": [
    { "part": "Label", "props": { "as": "h2" } },
    { "part": "Body" },
    { "part": "Metadata" },
    { "part": "RequiredStatement" }
  ]
}
```

Where each needs facts or words of its own, leave the Root out, and give each a `section` in one grid, with its own `Canvas`. Its `Metadata` takes a `value`, as above:

```json
{
  "root": false,
  "parts": [
    {
      "element": "div",
      "props": {
        "style": {
          "display": "grid",
          "gridTemplateColumns": "repeat(auto-fit, minmax(min(100%, 19rem), 1fr))"
        }
      },
      "children": [
        {
          "element": "section",
          "children": [
            {
              "part": "Label",
              "props": { "label": "The Great Wave off Kanagawa", "as": "h2" }
            },
            {
              "part": "Canvas",
              "props": {
                "iiifContent": "https://example.org/great-wave/manifest.json",
                "label": "The Great Wave off Kanagawa"
              }
            },
            {
              "part": "RequiredStatement",
              "props": {
                "value": {
                  "label": { "en": ["Attribution"] },
                  "value": { "en": ["Minneapolis Institute of Art"] }
                }
              }
            }
          ]
        }
      ]
    }
  ]
}
```

To set two places in one work side by side, give `clover_preview_layout` its `compare`.

## Add words of the page's own

Your words go in parts: a title in a `Label`'s `label`, a welcome or a caption in a `Value`'s `value`, a paragraph each. Title it for what it holds, "Winslow Homer's watercolors", never with a stock title, "Gallery".

```json
{
  "parts": [
    { "part": "Label", "props": { "label": "Waves and calm", "as": "h1" } },
    {
      "part": "Value",
      "props": {
        "value": "Two prints from one series, a storm and a still morning.",
        "as": "p"
      }
    },
    { "part": "Body" }
  ]
}
```

Under a title they read as more of it, and under the Body as its caption. A few paragraphs go in the second pane of a `Split`, with the credit under the two, always in sight.

The Viewer takes no words of yours: its title is the record's. For a gallery, give `title`, or for a welcome too, the Collection as JSON, with its `label` and `summary`, of which two lines show.

## Leave the rest to Clover

- **Spaces.** The closer two things are related, the less there is between them: a title is nearest its summary, and one work farthest from another. A `gap` of yours makes every space in its box alike, and that is lost. For more room, add it in one place, in Clover's own sizes, from `var(--clover-space-s)` through `-m`, `-l` and `-xl` to `var(--clover-space-2xl)`: `padding` in the `root`'s `style`, around it all, or `marginBlockStart` in a part's, over that part.
- **Sizes of type.** Titles are larger, and credits smaller. For one part's words smaller, give it a `fontSize` of `var(--clover-text-s)` in its `style`.
- **Frames, fills and shadows.** Use none. White space does their work.
- **Heights.** Change a Body's only where asked, in its own `style`.

## Before you reply

- Show the layout, a draft too, and never its JSON.
- Read the answer's `notes`. Each says what to change, and where. Change it and call again.
- Say what you made in a sentence or two, and what you chose yourself: a font, a title, a fact left out.
- You cannot see the view. Say what is in it, not how it looks, and ask whether it is right.
