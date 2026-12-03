import "./setupBrowser";

import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

import { cloverI18n } from "./i18n/config";

// runs a cleanup after each test case (e.g. clearing jsdom), and puts Clover's interface
// language back to the visitor's, so a test's choice never reaches the next. The pointer
// moves, too, where there is a document (a server render has none): a list's keys used
// in one test are in use until it does (`ui/radioPick`), and a test's own pointer,
// wherever it fires from, has then come from somewhere else.
afterEach(() => {
  cleanup();
  void cloverI18n.chooseInterfaceLanguage();
  if (typeof document === "undefined") return;
  for (const at of [-2, -1])
    document.dispatchEvent(
      new MouseEvent("mousemove", { clientX: at, clientY: at }),
    );
});
