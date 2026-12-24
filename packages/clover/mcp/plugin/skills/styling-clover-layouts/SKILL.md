---
name: styling-clover-layouts
description: Give what Clover shows a site's own look, its colors and its fonts, readable at WCAG 2.2 AA's contrast, and keep that look in the code and the files. Use it when a person names a color, a font, an institution, a website or a mood, or asks for light or dark.
---

# Style a Clover layout

Clover follows the app it is in, its light or dark theme and its font. Change that only when the person asks for a look or describes one. Then give the look in `styling`, and Clover works out every other color from it, readable on every part.

## Hear what they ask for

| They say                                           | You give                                                                                      |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| "Our green is #1b5e3f"                             | `accent`. The title, the links and what is chosen take it.                                    |
| "Our pages are cream, with dark brown text"        | `background` and `text`, together. The title takes the text's color.                          |
| "…and a dark red"                                  | `accent` as well, for the links and what is chosen.                                           |
| "Our headings are in EB Garamond"                  | `titleFont`                                                                                   |
| "Our font is Inter"                                | `font`                                                                                        |
| "On a dark page"                                   | `theme`, as `dark`                                                                            |
| "In our library's colors", and no codes            | One `accent`, the color the institution is known for. Say which you used, and ask for theirs. |
| "Elegant", "quiet", "the way a museum would do it" | One good font, and room around the work. Choose no color they did not name.                   |

Give what they named and no more. A library's cream pages, dark brown text, dark red and EB Garamond are:

```json
{
  "styling": {
    "background": "#faf6ee",
    "text": "#3b2f26",
    "accent": "#8b1e1e",
    "titleFont": "EB Garamond, serif"
  },
  "parts": [{ "part": "Label", "props": { "as": "h1" } }, { "part": "Body" }]
}
```

## Keep it readable

- **Trust the contrast check.** Words need 4.5:1 against what is behind them, and the edges of controls 3:1. Where a color you give falls short, the answer says so and what was used, or what would work. Tell the person in plain words: "White is too faint on that yellow, so I used a dark gray."
- **Color no part by itself but the title.** Where they ask for a title in a color of its own, give the `Label` a `color` in its `style`. Color a list or a pane so, and some of the words in it vanish. A band takes both a ground and a color for its words:

```json
{
  "parts": [
    {
      "element": "header",
      "props": { "style": { "background": "#4e2a84", "color": "#ffffff" } },
      "children": [{ "part": "Label", "props": { "as": "h1" } }]
    },
    { "part": "Body" }
  ]
}
```

- **Let color help, never carry the meaning by itself.** Name a thing in words too.
- **Put no words over a picture.** Set them above it, below it or beside it.

## Choose a font

Clover loads some seventy open families by name, in a conversation and on a page. Choose one that suits the work and the place:

- **Old books and manuscripts:** EB Garamond, Cormorant Garamond, Cardo, Libre Caslon Text.
- **Newspapers, letters and essays:** Newsreader, Source Serif 4, Literata, Merriweather.
- **Museums and galleries:** Libre Franklin, Instrument Sans, Work Sans, Libre Baskerville.
- **Posters and modern design:** Josefin Sans, Oswald, Poppins, DM Sans.
- **Typescripts and field notes:** Courier Prime, IBM Plex Mono.
- **Everyday sites:** Inter, Open Sans, Roboto, Lato, Montserrat, Public Sans.
- **Easiest to read:** Atkinson Hyperlegible, Lexend.

A font that Clover cannot load shows only where the person's computer has it, and the answer says so. Put a near one after it, `"Akkurat, Inter, sans-serif"`, and say that you did. One family for the titles and one for the text are enough.

## Keep the look

- Give `styling` with every call, or inside the `layout`. A call with neither goes back to the app's own look.
- The code and the files wear it too. Never write colors into an exported file by hand.
- An accent may be lighter in a dark app. It is the same color, made to read there. A page on the web is light, unless its `theme` or its `background` is dark.

## Put it right

| What they tell you                     | Why                                                                    | What to do                                                     |
| -------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------- |
| "The title isn't in our color"         | A ground or a text color was given, so the title takes the text's.     | Give the `Label` that `color`, in its own `style`.             |
| "The page came out white"              | The look was given with one call, and not with the next.               | Put `styling` in the layout, and show or export it again.      |
| "That isn't our font"                  | It is not an open one, so this computer shows the next in the list.    | Name a near one from the list above.                           |
| "Some of the words are hard to read"   | A color sits on one part alone.                                        | Take it off, and give the color in `styling`.                  |
| "Why is it light when my app is dark?" | The layout has colors of its own that cannot be read on a dark page.   | Give the look in `styling`, in place of those colors.          |
| "It's too spread out", or "too tight"  | A `gap`, a margin or a padding in the layout replaced Clover's spaces. | Take it out, or use one of Clover's sizes, `--clover-space-m`. |
