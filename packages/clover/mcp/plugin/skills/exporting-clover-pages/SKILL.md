---
name: exporting-clover-pages
description: Put a Clover page or a person's annotations online at an address to share, or hand a layout over as files or code, and change it later without losing the rest of it. Use it when a person asks to share, publish or host what they made, asks for a link, a page, a file, code or a download, names GitHub, or brings back clover-layout.json.
---

# Export a Clover page

## Give a link, then ask where it will live

Asked how to send or share something, make its link and give it at once. Then ask: "Is a link enough? I can also help you put a page of your own on a free website, or give you the files." All else follows from the answer:

| They want                              | Give `clover_export_layout`                                                    |
| -------------------------------------- | ------------------------------------------------------------------------------ |
| A link to send now                     | `formats` of `link`, and no `site`: the link is `online.open` in the answer    |
| A page of their own online, free       | `site`: their GitHub username and a folder, `nulib/van-gogh`                   |
| A page on web space they have          | `site`: the web address of a folder there                                      |
| Their annotations alone, at an address | `site`, and `formats` of `json`                                                |
| A site or an app they are building     | `formats` of `react`, `web-components` or `js`, and `site` for the annotations |
| A page to show from their computer     | `formats` of `html` and `json`, and no `site`                                  |

The link opens the work, with their annotations over it, in Clover's own Viewer on its own site: nothing goes online, and nobody signs up for anything. It does not open the layout, so say so where that is what they liked. Several works have no link together, nor do annotations that are too many or in more than one set, nor a work that is not published, or is at an http:// address: the answer says so, and what to do. With `online: false`, the site the work is on lets no other page show it: give them a link to the work there.

Give it all you gave `clover_preview_layout`, their annotations too, or the `layout` in its answer, so what they saw is what they get. Give a page a `title` that says what it shows, in their words where they named it, never a stock one such as "Exhibit". A work given as JSON is left out of that `layout`: put it back first, as the `notes` say. Never type these files yourself. The tool gives each resource its address, and each annotation too.

## Look it over first

- It has a heading, a `Label` before the view, and the credit whole, a `RequiredStatement`.
- Every Canvas can be reached: `Items`, where there is more than one.
- A film or a recording with speech has captions. If it has none, say so: WCAG asks for them (1.2.2).
- Names, dates and captions are the record's own words. If its credit limits who may show the work, say so before anything goes online.

## Put it online

- With no GitHub account, they make one, free, at github.com/signup, confirm their email, and tell you the username.
- Name the folder yourself, in two or three words for the work, and say the address before you export: "Your page will be at https://nulib.github.io/van-gogh/. Is nulib your username?"
- Give them the answer's `online.steps`, in order, each with its link, and add none of your own. Their website is made once. Every page after that is one upload.
- If GitHub lists their website's files where it should ask for new ones, the branch isn't `main`. Export again with its name in `site`: `https://github.com/nulib/nulib.github.io/tree/master/van-gogh`.
- **Always tell them about their annotations.** They are in a file of their own, `annotations.json`, with its own address beside the page's. Anyone can open it in Clover, read it or build on it, and cite one by its number, `annotations.json#2`. Few other viewers open annotations by themselves, so send people the link in the last of the steps. To show them in another, whoever runs it names their address in `annotations` on the work's Canvas, in a Manifest of its own.
- Where others will cite the annotations, offer to say who made them. In the layout, give each a `creator`, a `Person` with their `name`, and the date it was `created`. The file keeps both, though Clover does not show them.
- If you have a tool that writes to GitHub, offer it. Use it only once they say yes to that repository, that folder and those files.
- Suggest no other host, and no page made in this app: an artifact can't show pictures from other sites.
- To set the page inside a site they have, WordPress or LibGuides say, put it online first. Then give them an `iframe` of its address, with a `title` and a `height`. Where their site takes none, they link to it.

If the page still says 404 after ten minutes, ask whether they confirmed their email. If they made the website just now, have them open the repository's Settings, then Pages. If they had it before, leave that setting alone, as it says how their whole site is published: ask how it is built, and where it keeps files that go online as they are.

If it opens without its annotations, or says "Error loading resource.", check that ten minutes have passed and every file is online, as a long page reads its annotations from `annotations.json` there. If they are, and it still says so, the site the work is on refuses other pages: link to the work there.

## Hand it over

- Say what each file is for, as its `about` does. `index.html` is the page, and needs no other file unless its `about` names one. `clover-layout.json` is its plan, to attach to a conversation when they want to change it.
- Say that the page needs the internet: Clover and the pictures come from the web, and the pictures stay with the institutions that hold them.
- Leave the files' text out of your reply where the app lists them.

## Change it later

- Start from the whole `clover-layout.json`, in the conversation that made it too: begun again, the page may give a number someone has cited to another annotation. With only the page's address, add `clover-layout.json` to it. Change what was asked, and give all of it back.
- With only an `annotations.json`, give all of it, with its folder as `site`: each annotation with the `id` it has there, and a new one with none. What you give is the whole of the file. Ask whether any was taken out since: only `clover-layout.json` has the last number.
- Show it before you export it. Annotations added with `clover_preview_layout` join the set they have, which keeps its address and its numbers. Where the layout only names that set, by its address, put the JSON of `annotations.json` in place of the address first, or the new ones are a second set beside it.
- The `site` comes with it. Ask whether that is still where it goes. Given another, the annotations go there too, with their numbers. With none, ask whether the page is online already, and give its address.
- They upload every file again by the same names, as most pages hold a copy of their annotations.
- To take it down, they open its folder on GitHub, press the three dots, then Delete directory, then Commit changes. GitHub keeps the earlier versions, where anyone can find them.
