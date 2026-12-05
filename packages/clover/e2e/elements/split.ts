// base.css's tiers, where the page asks for them (`?css=base`), before any element connects.
import "./tiers";
// Every element, as `@nulib/clover/web-components` defines them.
import "../../src/web-components/index";
import { layoutOf, splitHtml } from "../split-layouts";

/*
 * One layout of a Split as elements (`?layout=<key>`, `../split-layouts.ts`), over
 * `&content=` (the Cookbook's book, by default), written into the page as a page's own
 * markup is.
 */
const params = new URLSearchParams(location.search);
document.getElementById("app")!.innerHTML = splitHtml(
  layoutOf(params.get("layout")),
  params.get("content") ?? "https://fixtures.test/0009-book-1.json",
);
