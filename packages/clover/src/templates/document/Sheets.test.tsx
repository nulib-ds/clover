import { act, fireEvent, render, waitFor } from "@testing-library/react";
import React from "react";

import modelJson from "../../fixtures/iiif-cookbook/0608-mvm-3d-v4.json";
import { initCloverI18n } from "../../i18n";
import * as Templates from "../index";

/** A Scene's code, held back until the test lets it go, as a network holds it. */
const code = vi.hoisted(() => {
  let letGo = () => {};
  const held = new Promise<void>((resolve) => (letGo = resolve));
  return { held, letGo };
});
vi.mock("../../components/Scene/Connected", async (original) => {
  const scene = await original<object>();
  await code.held;
  return scene;
});

beforeEach(() => initCloverI18n({ lng: "en" }));

describe("Document's pages", () => {
  it("give focus to a page the arrow keys come to once its view is there (WCAG 2.4.3)", async () => {
    const page = "https://example.org/canvas/page";
    const { container } = render(
      <Templates.Document
        iiifContent={{
          ...modelJson,
          items: [
            {
              id: page,
              type: "Canvas",
              label: { en: ["A page"] },
              width: 1000,
              height: 1400,
              items: [
                {
                  id: `${page}/painting`,
                  type: "AnnotationPage",
                  items: [
                    {
                      id: `${page}/painting/1`,
                      type: "Annotation",
                      motivation: ["painting"],
                      body: {
                        id: "https://example.org/page.jpg",
                        type: "Image",
                      },
                      target: { id: page, type: "Canvas" },
                    },
                  ],
                },
              ],
            },
            ...modelJson.items,
          ],
        }}
      />,
    );
    const view = () =>
      container.querySelector<HTMLElement>(".clover-canvas-viewport");
    await waitFor(() => expect(view()).not.toBeNull());
    const first = view()!;
    act(() => first.focus());
    fireEvent.keyDown(first, { key: "ArrowDown" });
    // Gone with its page, and the Scene not there for a few frames.
    await waitFor(() => expect(first).not.toBeInTheDocument());
    await act(() => new Promise((done) => setTimeout(done, 100)));
    expect(view()).toBeNull();
    code.letGo();
    await waitFor(() => expect(view()).toHaveFocus());
  });
});
