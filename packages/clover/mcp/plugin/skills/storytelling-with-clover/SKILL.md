---
name: storytelling-with-clover
description: Tell a story about a IIIF work, or several, on a page whose picture moves to each place as its words are read. Use it when a person asks for a story, a narrative, a visual essay, a guided tour of a picture, a long article or blog post about a work, or scrollytelling.
---

# Tell a story with Clover

A story takes people through a work a piece at a time. Each piece is a `Passage`, a few words and the place in the picture they are about. As someone scrolls to it, the picture moves there. You choose the places and write the words. Clover keeps the picture in sight, beside the words where there is room and over them where there is not. For a paragraph or two about a picture, this is more than you need: put them in a `Value` beside the `Body`.

## Show the work first

Call `clover_preview_layout` with the work's address before you write anything or ask for anything. The answer gives you its record, to write from, and each Canvas's `id`, width and height, to place things by. Show several works together.

The answer never says what is where in a picture. If you cannot look at it, write a first draft from the record, with every passage over the whole picture, and show that. Then ask the person to attach the picture, or to say where each thing is.

## Lay it out as a list

Give the title, the `Body`, its passages in order and the credit in one list. Leave out a `Split`, a box around the passages and heights of your own, since Clover sets the two side by side:

```json
{
  "resource": "https://example.org/great-wave/manifest.json",
  "parts": [
    { "part": "Label", "props": { "label": "Under the wave" } },
    { "part": "Body" },
    {
      "part": "Passage",
      "children": [
        {
          "part": "Value",
          "props": {
            "value": "A great wave is about to break over three boats. Far behind it stands Mount Fuji, small enough to miss.",
            "as": "p"
          }
        }
      ]
    },
    {
      "part": "Passage",
      "props": { "target": "#xywh=4960,3960,2200,1280" },
      "children": [
        { "part": "Label", "props": { "label": "The mountain" } },
        {
          "part": "Value",
          "props": {
            "value": "Mount Fuji sits low between the waves, white with snow. Every print in the series has the mountain in it.",
            "as": "p"
          }
        }
      ]
    },
    { "part": "RequiredStatement" }
  ]
}
```

A `target` is a place, written as IIIF writes one: `#xywh=`, then the left edge, the top edge, the width and the height of a region, in the Canvas's own pixels. On another Canvas, begin with its `id`: `https://example.org/canvas/2#xywh=100,200,900,600`. With no `target`, a passage shows the whole of the first Canvas. In a recording, `#t=85` goes to 1 minute 25 seconds, and nothing plays until it is pressed.

## Choose the places

- **Look at the picture before you name a place in it.** A story that says "the mountain" over a stretch of sky is worse than one with fewer places.
- **Measure a place as shares of the picture,** then multiply them by the Canvas's width and height, since the copy you see is smaller. What begins halfway across a Canvas 9,568 wide begins at 4,784.
- **Begin with the whole, and end with it.** People need to know what they are looking at before they look closely.
- **Leave room around each thing,** so it can be told where in the picture it is. A region as wide as a quarter of the picture reads well, and one narrower than a tenth shows only its grain.
- **Go to a place near the last one** where the story allows. A picture that jumps about is hard to follow.

## Write the passages

- **One idea each.** Give it a short title, a `Label`, which Clover makes a heading, and one to three paragraphs, a `Value` each. Six to twelve passages make a long article.
- **Say what is there, then what it means.** The words must stand on their own, for someone who cannot see the picture or has not looked up. Write "three fast boats, their crews bent low", never "as you can see here" or "on the left".
- **Say where each fact comes from.** Take it from the work's record or from a source you can name, and link the source in the passage: a `Value` whose `format` is `text/markdown` reads `[the record](https://example.org/record)`, lists and bold type. Say so where a reading is your own.
- **Quote someone in quotation marks,** and say who it is. Clover's Markdown has no quotation, table or picture.
- **Give information its own shape.** Dates and makers go in a `Metadata` with the facts you chose as its `value`. Another work to compare is a `Canvas` with its own `iiifContent` and a `label`, two or three in one story at the most, as each loads by itself.

## Tell it across several works

A passage can be about another work. Give it that work's address, as its `manifestId`, and a `target` in it: `"props": { "manifestId": "https://example.org/fine-wind/manifest.json", "target": "#xywh=3100,900,2400,1700" }`. The picture changes to that work as the passage is reached, and changes back for someone who scrolls up. The passages after it stay with it until one names another. Up to twelve works can be told in one story.

- **The `resource` is the work the story begins with.** The Collection they are in does too, but opens at its own first work before it goes to yours.
- **Put the `RequiredStatement` right after the `Body`.** It stays under the picture, and always credits the work in view.
- **Name the work in the passage that comes to it,** its maker and its date, since the title at the top is the story's own.

## Before you reply

- Show the story with `clover_preview_layout`, a draft too. People judge a story by scrolling it. Leave its JSON out of your reply.
- In the conversation the story scrolls inside its own view. Exported, it is a page that scrolls as any page does.
- Say how many passages there are, which places you are sure of, and which you would like checked.
- Someone who asks their computer for less motion sees the picture change at once, with no glide. You need do nothing for that.
