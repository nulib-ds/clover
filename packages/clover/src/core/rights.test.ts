import { rightsOf } from "./rights";

describe("rightsOf", () => {
  it("reads the string Presentation 3 gives", () => {
    expect(rightsOf("http://creativecommons.org/licenses/by/4.0/")).toBe(
      "http://creativecommons.org/licenses/by/4.0/",
    );
  });

  it("reads an object that names the statement by its id, as Europeana writes it", () => {
    expect(
      rightsOf({
        id: "http://rightsstatements.org/vocab/InC/1.0/",
        type: "Text",
        format: "text/html",
      }),
    ).toBe("http://rightsstatements.org/vocab/InC/1.0/");
  });

  it("reads the first of several that reads", () => {
    expect(
      rightsOf([
        {},
        { id: "http://creativecommons.org/publicdomain/mark/1.0/" },
        "http://creativecommons.org/licenses/by/4.0/",
      ]),
    ).toBe("http://creativecommons.org/publicdomain/mark/1.0/");
  });

  it("reads nothing where no address is", () => {
    for (const value of [undefined, null, "", 4, {}, { id: 4 }, { id: "" }, []])
      expect(rightsOf(value)).toBeUndefined();
  });
});
