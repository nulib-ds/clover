import { describe, expect, it } from "vitest";

import { saysWhose, siteOnly } from "docs/lib/compose/personal-sites";

describe("siteOnly", () => {
  const said = (address: string) => siteOnly(new URL(address));

  it("says a library's site, with its port", () => {
    expect(said("https://IIIF.example.org/works/1/manifest.json")).toBe(
      "iiif.example.org",
    );
    expect(said("https://iiif.example.org:8182/iiif/3/x/info.json")).toBe(
      "iiif.example.org:8182",
    );
  });

  it("says the service alone where the host is a person's name on it", () => {
    for (const [address, service] of [
      ["https://nulib.github.io/van-gogh/", "github.io"],
      ["https://Nulib.GitHub.io/a/manifest.json", "github.io"],
      ["https://rosa.gitlab.io/x", "gitlab.io"],
      ["https://rosa.netlify.app/x", "netlify.app"],
      ["https://main--rosa.netlify.app/x", "netlify.app"],
      ["https://rosa.wordpress.com/2026/x", "wordpress.com"],
      // Files in a repository, whose address has the username in its path.
      [
        "https://raw.githubusercontent.com/jane-halloran/iiif/main/manifest.json",
        "githubusercontent.com",
      ],
    ])
      expect(said(address), address).toBe(service);
    // Only as the service itself writes it: another site's name may end alike.
    expect(said("https://notgithub.io/x")).toBe("notgithub.io");
  });

  it("says nothing of a file Clover wrote for someone, on any site", () => {
    for (const file of [
      "annotations.json",
      "annotations-2.json",
      "clover-layout.json",
    ])
      expect(said(`https://halloran.example.edu/kalighat/${file}`)).toBe(
        undefined,
      );
    // A library's own page of annotations is its site's, by another name.
    expect(said("https://iiif.example.edu/1/list/annotations.jsonld")).toBe(
      "iiif.example.edu",
    );
  });
});

describe("saysWhose", () => {
  it("is of an address that names a person, by its host, its path or its file", () => {
    for (const address of [
      "https://nulib.github.io/van-gogh/manifest.json",
      "https://people.example.edu/~ahalloran/kalighat/",
      "https://people.example.edu/%7Eahalloran/kalighat/notes.json",
      "https://www.example.edu/people/~jhalloran/kalighat/notes.json",
      "https://halloran.example.edu/kalighat/annotations.json",
    ])
      expect(saysWhose(new URL(address)), address).toBe(true);
    for (const address of [
      "https://iiif.example.org/works/1/manifest.json",
      "https://IIIF.example.org:8182/iiif/3/x~1/info.json",
    ])
      expect(saysWhose(new URL(address)), address).toBe(false);
  });
});
