import { render, screen, waitFor, within } from "@testing-library/react";
import { computeAccessibleName } from "dom-accessibility-api";
import React from "react";

import tocJson from "../fixtures/iiif-cookbook/0024-book-4-toc.json";
import { SEARCH_V2, manifest } from "../fixtures/search";
import { initCloverI18n } from ".";
import * as Clover from "../index";
import * as Templates from "../templates";

beforeEach(() => initCloverI18n({ lng: "en" }));

/** Every landmark on the page by its role and name, as a screen reader lists them. */
const LANDMARKS = "nav, aside, form[role=search], [role=region]";
const landmarks = () =>
  [...document.querySelectorAll<HTMLElement>(LANDMARKS)].map(
    (element) => `${element.localName} ${computeAccessibleName(element)}`,
  );

const PLACES = ["1 / 2", "2 / 2"];

/*
 * Views side by side, each named by the page (Mat, 2026-12-18: "Number each view"):
 * each a group so named, and each landmark inside named by its own words and then the
 * view's, so a list of landmarks tells one view's from the next (axe's
 * `landmark-unique`).
 */
describe("A Root the page names", () => {
  it("is a group so named, whose landmarks each add its name to their own", async () => {
    render(
      <>
        {PLACES.map((place) => (
          <Clover.Root key={place} iiifContent={tocJson} aria-label={place}>
            <Clover.Items layout="pager" />
            <Clover.Contents />
            <Clover.Panel />
          </Clover.Root>
        ))}
      </>,
    );
    for (const place of PLACES) {
      const view = screen.getByRole("group", { name: place });
      expect(view).toHaveClass("clover-root");
      expect(
        await within(view).findByRole("navigation", {
          name: `Contents ${place}`,
        }),
      ).toBeInTheDocument();
      expect(
        await within(view).findByRole("navigation", {
          name: `Items ${place}`,
        }),
      ).toBeInTheDocument();
      expect(
        within(view).getByRole("complementary", {
          name: `Information panel ${place}`,
        }),
      ).toBeInTheDocument();
    }
    // No two alike, and the name said once: by the group, its words held out of sight.
    const listed = landmarks();
    expect(listed).toHaveLength(6);
    expect(new Set(listed).size).toBe(listed.length);
    const named = screen.getByRole("navigation", { name: "Contents 1 / 2" });
    const holder = document.getElementById(
      named.getAttribute("aria-labelledby")!.split(" ")[1],
    );
    expect(holder).toHaveTextContent("1 / 2");
    expect(holder).not.toBeVisible();
  });

  it("names its Search's landmark by its field's label, then by itself", async () => {
    render(
      <>
        {PLACES.map((place) => (
          <Clover.Root
            key={place}
            iiifContent={manifest([{ id: SEARCH_V2, type: "SearchService2" }])}
            aria-label={place}
          >
            <Clover.Search />
          </Clover.Root>
        ))}
      </>,
    );
    for (const place of PLACES)
      expect(
        await screen.findByRole("search", { name: `Search ${place}` }),
      ).toBeInTheDocument();
  });

  it("may be named by an element of the page's, which its landmarks add", async () => {
    render(
      <>
        <h2 id="before">Before</h2>
        <Clover.Root iiifContent={tocJson} aria-labelledby="before">
          <Clover.Contents />
        </Clover.Root>
      </>,
    );
    expect(
      await screen.findByRole("navigation", { name: "Contents Before" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Before" })).toHaveClass(
      "clover-root",
    );
  });

  it("keeps the language of a landmark's own words, before its name", async () => {
    render(
      <div lang="de">
        <Clover.Root iiifContent={tocJson} aria-label="1 / 2">
          <Clover.Contents />
        </Clover.Root>
      </div>,
    );
    const nav = await screen.findByRole("navigation", {
      name: "Contents 1 / 2",
    });
    const [own, root] = nav.getAttribute("aria-labelledby")!.split(" ");
    // Clover's words in English on a German page, marked so once the page's language is
    // read (WCAG 3.1.2); the page's name for the view after them, in the page's.
    await waitFor(() =>
      expect(document.getElementById(own)).toHaveAttribute("lang", "en"),
    );
    expect(document.getElementById(root)).toHaveTextContent("1 / 2");
    expect(document.getElementById(root)).not.toHaveAttribute("lang");
  });
});

describe("A Root the page does not name", () => {
  it("is no group, and its landmarks keep their own names", async () => {
    const { container } = render(
      <Clover.Root iiifContent={tocJson}>
        <Clover.Items layout="pager" />
        <Clover.Contents />
        <Clover.Panel />
      </Clover.Root>,
    );
    await screen.findByRole("navigation", { name: "Contents" });
    expect(
      container.querySelector(".clover-root")?.getAttribute("role"),
    ).toBeNull();
    expect(landmarks()).toEqual(
      expect.arrayContaining([
        "nav Items",
        "nav Contents",
        "aside Information panel",
      ]),
    );
  });
});

describe("A template the page names", () => {
  it("Default: one group so named, its Panel's landmark adding it", async () => {
    render(<Templates.Default iiifContent={tocJson} aria-label="1 / 2" />);
    expect(
      await screen.findByRole("complementary", {
        name: "Information panel 1 / 2",
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("group", { name: "1 / 2" })).toHaveLength(1);
  });

  it("Document: its sidebar, its pages' column and its aside each add it", async () => {
    render(
      <Templates.Document
        iiifContent={tocJson}
        aria-label="1 / 2"
        defaultPanelOpen
      />,
    );
    expect(
      await screen.findByRole("region", { name: "Ethiopic Ms 10 1 / 2" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("complementary", { name: "Items 1 / 2" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("complementary", { name: /^About 1 \/ 2$/ }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("group", { name: "1 / 2" })).toHaveLength(1);
  });
});
