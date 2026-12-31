---
name: exporting-clover-pages
description: Give a Clover layout as files for a website that look as it did in the conversation, and change a saved layout later without losing the rest of it. Use it when a person asks for a page, a file, code or a download, or brings back clover-layout.json.
---

# Export a Clover page

## Export what was shown

Give `clover_export_layout` the `layout` from the last answer, as it is, so that what they saw is what they get. Choose `formats` by where it is going:

| They have                                     | `formats`                                                                           |
| --------------------------------------------- | ----------------------------------------------------------------------------------- |
| A website and no developer, or they don't say | `html` and `json`: `index.html`, the whole page, and `clover-layout.json`, its plan |
| A React project                               | `react`: a component, and the stylesheet it imports                                 |
| A site built with a bundler                   | `web-components`: the markup, and its stylesheet                                    |
| A page of their own that adds it by script    | `js`: a module, and its stylesheet                                                  |

Give a `title` that says what the page shows, never a stock one such as "Exhibit" or "Clover": `index.html` is not written without it. It names the browser's tab. Over works side by side it is the page's heading as well. A page of one work has its `Label` for a heading, in the record's words, and the `title` shows nowhere on it. Where the person names the page, "call it The Great Wave", use their words for both, with the `Label`'s `label`, or tell them which is which.

A work given as JSON is left out of the layout in the answer. Put it back first, as the answer's `notes` say. An export with no work is refused.

## Look it over first

- It has a heading: a `Label` before the view.
- It has the credit, whole: a `RequiredStatement`.
- Every Canvas can be reached: `Items`, where there is more than one.
- A film or a recording with speech has captions. If it has none, say so: WCAG asks for them (1.2.2).
- Names, dates and captions are the record's own words.

## Hand it over

- Say which file to keep and what each is for: "`index.html` is the page. Put it on your site, or open it to have a look. `clover-layout.json` is its plan. Attach it to a conversation when you want to change the page."
- Say that the page needs the internet: Clover, its fonts and the pictures come from the web, and the pictures stay with the institutions that hold them.
- Ask them to open it once where it will live. Some museums' sites refuse other pages, and then it says "Error loading resource." Where a note says that a site does, tell them before they publish, and offer a link to the museum's own page.
- Leave the files' text out of your reply where the app lists them.

## Change it later

- Start from the whole `clover-layout.json`. Change only what was asked, and give all of it back. Never build a new layout from the one part they mention.
- Show it before you export it, so the person sees the change.
- Keep the files' names, so the new ones take the place of the old.
- A layout saved by an earlier Clover keeps its even spaces. The answer's `notes` say which line to leave out for Clover's own.
