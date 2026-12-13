/*
 * The viewer app's entry: Clover's elements, the Viewer and every part a layout may
 * hold, and the app around them. Each element is a stub until one is on the page, so a
 * result that asks for the Viewer alone runs no part's code. The build makes one HTML
 * file of this (`build/single-file.mjs`), which a server gives a host as its UI resource.
 */
// First, on purpose: see the module.
import "./no-eval";
import "@nulib/clover/web-components";
import { App } from "@modelcontextprotocol/ext-apps";
import { APP_NAME, start } from "./app";

declare const __CLOVER_VERSION__: string;

void start(
  new App(
    { name: APP_NAME, version: __CLOVER_VERSION__ },
    // `get_displayed_work`'s description changes with the work displayed.
    { tools: { listChanged: true } },
  ),
);
