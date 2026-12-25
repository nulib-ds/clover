/*
 * `inert` in a browser that has none (Chrome 99 to 101, Firefox 97 to 111, Safari 15.4;
 * WCAG 2.4.3, 2.4.11): what is covered is out of Tab's way and of a screen reader's, takes
 * no focus, and is as the page wrote it once it is uncovered.
 */
import { giveFocus } from "../hooks/useKeptFocus";
import { withoutInert } from "./testing/withoutInert";

const PAGE = `
  <main>
    <a href="#one">One</a>
    <ul role="listbox">
      <li role="option" tabindex="0">First</li>
      <li role="option" tabindex="-1">Second</li>
    </ul>
    <p>Words</p>
    <div id="view" tabindex="0">A view</div>
    <aside aria-hidden="false"><button>Inner</button></aside>
    <iframe title="A frame"></iframe>
  </main>
  <nav><button id="open">Open</button><button>Close</button></nav>`;

const at = <T extends HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
/** What Tab stops on, in its order. */
const stops = () =>
  Array.from(document.body.querySelectorAll<HTMLElement>("*"))
    .filter((element) => element.tabIndex >= 0)
    .map((element) => element.textContent || element.title);
/** The page as written. */
const written = () => document.body.innerHTML;
/** Once the page's changes have been heard of, and a frame has passed. */
const heard = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
const cover = (on = true, element = at("main")) => {
  element.toggleAttribute("inert", on);
  return heard();
};

afterEach(() => {
  vi.doUnmock("./inertStandIn");
  vi.resetModules();
});

it("asks for nothing in a browser that has its own", async () => {
  const standIn = vi.fn();
  vi.doMock("./inertStandIn", () => ({ standIn }));
  const { needStandIns } = await import("./needStandIns");
  needStandIns();
  await vi.dynamicImportSettled();
  expect(standIn).not.toHaveBeenCalled();
  withoutInert();
  needStandIns();
  await vi.dynamicImportSettled();
  expect(standIn).toHaveBeenCalledOnce();
});

describe("in a browser with no `inert` of its own", () => {
  const observe = vi.spyOn(MutationObserver.prototype, "observe");
  afterAll(() => {
    for (const observer of observe.mock.contexts)
      (observer as MutationObserver).disconnect();
  });
  beforeAll(async () => {
    document.body.innerHTML = PAGE;
    // Covered before the stand-in has come.
    at("main").setAttribute("inert", "");
    const { standIn } = await import("./inertStandIn");
    standIn();
    expect(stops()).toEqual(["Open", "Close"]);
    at("main").removeAttribute("inert");
    await heard();
    // Asked for by every Root of the page, and there once.
    standIn();
  });
  beforeEach(() => {
    document.body.innerHTML = PAGE;
  });

  it("keeps Tab and a screen reader out of it, and gives the page back as it was", async () => {
    const before = written();
    expect(stops()).toHaveLength(7);
    await cover();
    expect(stops()).toEqual(["Open", "Close"]);
    expect(at("main")).toHaveAttribute("aria-hidden", "true");
    await cover(false);
    expect(written()).toBe(before);
  });

  // As a site's header beside a view that fills the window: its stops are in there with it.
  it("keeps out what a page's own shadow tree holds, whose host alone is written on", async () => {
    at("main").insertAdjacentHTML("beforeend", "<site-header></site-header>");
    const host = at("site-header");
    host.attachShadow({ mode: "open" }).innerHTML = "<a href='#home'>Home</a>";
    await cover();
    expect(host).toHaveAttribute("tabindex", "-1");
    await cover(false);
    expect(host).not.toHaveAttribute("tabindex");
  });

  it("keeps out what comes there meanwhile, and gives back what the page wrote", async () => {
    await cover();
    const [first, second] = document.querySelectorAll("li");
    // A list's one stop moves on, and the next view comes with a control of its own.
    first.setAttribute("tabindex", "-1");
    second.setAttribute("tabindex", "0");
    at("main").setAttribute("aria-hidden", "false");
    at("p").innerHTML = "<button>Play</button>";
    await heard();
    expect(stops()).toEqual(["Open", "Close"]);
    await cover(false);
    expect(first).toHaveAttribute("tabindex", "-1");
    expect(second).toHaveAttribute("tabindex", "0");
    expect(at("p button")).not.toHaveAttribute("tabindex");
    expect(at("main")).toHaveAttribute("aria-hidden", "false");
  });

  it("keeps out what comes to the page inert", async () => {
    document.body.insertAdjacentHTML(
      "beforeend",
      "<div><footer inert><video controls></video><button>Back</button></footer></div>",
    );
    await heard();
    expect(stops()).not.toContain("Back");
    expect(at("video")).toHaveAttribute("tabindex", "-1");
    expect(at("footer")).toHaveAttribute("aria-hidden", "true");
    await cover(false, at("footer"));
    expect(at("footer").outerHTML).toBe(
      '<footer><video controls=""></video><button>Back</button></footer>',
    );
  });

  it("gives back at once what is taken out of it", async () => {
    await cover();
    const [link] = document.querySelectorAll("a");
    at("nav").append(link);
    await heard();
    expect(link).not.toHaveAttribute("tabindex");
    expect(stops()).toEqual(["Open", "Close", "One"]);
  });

  it("lets go of focus there, and refuses it", async () => {
    const lost = vi.fn();
    at("#view").focus();
    at("#view").addEventListener("blur", lost);
    await cover();
    expect(lost).toHaveBeenCalled();
    expect(document.body).toHaveFocus();
    // Refused: it stays where it was, on the page or on what is not covered.
    at("#view").focus();
    expect(document.body).toHaveFocus();
    at("#open").focus();
    at("p").tabIndex = -1;
    const told = vi.fn();
    at("main").addEventListener("focusin", told);
    for (const covered of ["#view", "p", "main button"]) {
      at(covered).focus();
      expect(at("#open")).toHaveFocus();
    }
    expect(told).not.toHaveBeenCalled();
    // Uncovered, it is given in the same turn, and the view is a stop again.
    at("main").removeAttribute("inert");
    at("#open").blur();
    giveFocus(at("#view"));
    expect(at("#view")).toHaveFocus();
    await heard();
    expect(at("#view")).toHaveAttribute("tabindex", "0");
  });

  it("keeps one covered within another out of reach until it is uncovered too", async () => {
    const before = written();
    await cover(true, at("aside"));
    await cover();
    await cover(false);
    expect(stops()).not.toContain("Inner");
    expect(at("aside")).toHaveAttribute("aria-hidden", "true");
    expect(at("main")).not.toHaveAttribute("aria-hidden");
    await cover(false, at("aside"));
    expect(written()).toBe(before);
  });

  it("passes by a box that scrolls, where Firefox stops", async () => {
    Object.defineProperties(at("p"), {
      scrollHeight: { value: 200 },
      clientHeight: { value: 100 },
    });
    await cover();
    expect(at("p")).not.toHaveAttribute("tabindex");
    at("p").style.overflow = "auto";
    await cover(false);
    await cover();
    expect(at("p")).toHaveAttribute("tabindex", "-1");
    await cover(false);
    expect(at("p")).not.toHaveAttribute("tabindex");
  });
});
