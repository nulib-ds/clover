"use client";

import React, { useEffect, useRef, useState } from "react";

import { DrawnLayout, useClover } from "docs/components/Clover4/DrawnLayout";
import { ExampleSwitch } from "docs/components/Clover4/ExampleSwitch";
import { useNear } from "docs/components/Clover4/ViewerDocs";
import {
  type Fitted,
  type Gathered,
  collectionOf,
  fit,
  gatheredOf,
} from "docs/lib/compose/fit";
import {
  FIT_QUESTIONS,
  type FitQuestion,
  sitePath,
} from "docs/lib/compose/fit-questions";
import { type Layout, isViewer } from "docs/lib/compose/layout";
import { structureRead } from "docs/lib/compose/read-resource";
import type { Structure } from "docs/lib/compose/structure";
import { BESIDE } from "docs/lib/compose/write";
import { EXAMPLE, example } from "docs/lib/example";
import { useRouter } from "docs/lib/router";
import styles from "./FitQuestions.module.css";

/**
 * The fitter's worked questions (`docs/lib/compose/fit-questions.ts`), live, for judging
 * each layout by eye before its rule is kept (`/test/fit`; the plan's fourth phase: "A
 * page at `/test/fit` that shows every worked question live at the widths hosts give, as
 * `/test/split` does for Split. Each layout is judged there, with Clover's own
 * components, before it becomes a rule.").
 *
 * Each question's resources are read from this site as the page loads (its mocks, and
 * files of its own, as James Turner's annotations are), an AnnotationCollection with its
 * first page, as a server reads one (`structureRead`), and the
 * layout fitted to them here, by the engine a server fits with (`fit.ts`), at a title's
 * level of 3, under the question's heading. More than four are one Collection made of
 * them, as a server makes one for a conversation. Each is drawn as an agent's preview is
 * (`DrawnLayout.tsx`), in a box as wide as the switch says, or as its corner is dragged:
 * a phone's conversation, a desktop's and a wide one. Each is mounted only near the
 * window, as a browser keeps only so many WebGL contexts.
 */

const WIDTHS = [360, 640, 960];

/** The Viewer's heights, as a conversation's frame gives them (`FitQuestions.module.css`). */
const FRAME_HEIGHTS = {
  "--clover-body-height": "inherit",
  "--clover-template-document-height": "var(--frame-tall)",
} as React.CSSProperties;

/**
 * What a conversation's frame gives a layout, by its width (`viewer.css` in
 * `packages/clover/mcp/viewer`, where the window is the frame): a Body's height, and a
 * whole layout's, the Document template's and the Gallery's most. Several side by side
 * share the width, so each is shorter. In pixels, from the box's width as it is measured:
 * a length by its container (`cqw`) in an inherited property would be read against
 * whichever container is nearest where it is used, a Split's own among them.
 */
function useFrameHeights(
  box: React.RefObject<HTMLElement | null>,
  beside: boolean,
) {
  const [heights, setHeights] = useState<React.CSSProperties>({});
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const clamp = (least: number, value: number, most: number) =>
      Math.round(Math.min(Math.max(value, least), most));
    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width;
      const rem = parseFloat(
        getComputedStyle(document.documentElement).fontSize,
      );
      const [body, tall] = beside
        ? [
            clamp(14 * rem, 0.382 * width, 26 * rem),
            clamp(24 * rem, 0.618 * width, 40 * rem),
          ]
        : [
            clamp(16 * rem, 0.618 * width, 30 * rem),
            clamp(32 * rem, width, 44 * rem),
          ];
      setHeights({
        ["--clover-body-height" as string]: `${body}px`,
        ["--frame-tall" as string]: `${tall}px`,
      });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [box, beside]);
  return heights;
}

/** The Collection a question of more than four resources is shown as. */
const MADE = { id: "urn:example:collection", label: "Made for this question" };

/** A resource's type, as Presentation 3 names it: `sc:Manifest` is a Manifest. */
const typeOf = (json: unknown) => {
  const record = (json ?? {}) as Record<string, unknown>;
  return String(record.type ?? record["@type"] ?? "").replace(/^sc:/, "");
};

interface Read {
  /** Each resource's address on this site, and what it answered with. */
  read: { url: string; json: unknown }[];
  fitted: Fitted;
  /** The layout as drawn: the fitted one, over its resources. */
  layout?: Layout;
}

/** A question's resources read from this site, and the layout fitted to them. */
function useFitted(question: FitQuestion) {
  const { basePath } = useRouter();
  const [fitted, setFitted] = useState<Read | { failed: string } | null>(null);
  useEffect(() => {
    let live = true;
    const urls = question.resources.map(
      (path) => new URL(`${basePath}${sitePath(path)}`, location.origin).href,
    );
    Promise.all(
      urls.map((url) =>
        fetch(url).then((response) => {
          if (!response.ok) throw new Error(`${url}: ${response.status}`);
          return response.json() as Promise<unknown>;
        }),
      ),
    )
      .then(async (answers) => {
        const structures = await Promise.all(
          answers.map((json) => structureRead(json)),
        );
        if (!live) return;
        const read = urls.map((url, at) => ({ url, json: answers[at] }));
        if (structures.some((structure) => !structure))
          return setFitted({ failed: "A resource has no structure to fit." });
        const result = fit({
          needs: question.needs,
          searchQuery: question.searchQuery,
          structures: structures as Structure[],
          level: 3,
        });
        if (!result.ok) return setFitted({ read, fitted: result });
        let layout: Layout;
        if (result.gather) {
          const members = read.map(({ url, json }) =>
            gatheredOf(json, url, typeOf(json)),
          );
          layout = {
            ...result.layout,
            resource: JSON.stringify(collectionOf(members as Gathered[], MADE)),
          };
        } else
          layout =
            read.length > 1
              ? { ...result.layout, resources: urls }
              : { ...result.layout, resource: urls[0] };
        setFitted({ read, fitted: result, layout });
      })
      .catch((error: Error) => live && setFitted({ failed: error.message }));
    return () => {
      live = false;
    };
  }, [basePath, question]);
  return fitted;
}

export function FitQuestions() {
  const [width, setWidth] = useState(1);
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Fit layouts</h1>
      <p className={styles.lede}>
        {FIT_QUESTIONS.length} questions, each answered with a layout fitted to
        what it needs and to what its resources have, as a server for agents
        fits one. Each is in a box as wide as you choose, as a conversation
        gives it: a phone’s, a desktop’s, or a wide one. Drag a box’s corner for
        any width between.
      </p>
      <ExampleSwitch
        id="fit-width"
        label="Conversation width"
        options={WIDTHS.map((each) => ({
          key: String(each),
          label: `${each}px`,
        }))}
        chosen={width}
        onChoose={setWidth}
      />
      {FIT_QUESTIONS.map((question) => (
        <Question
          key={question.key}
          question={question}
          width={WIDTHS[width]}
        />
      ))}
    </div>
  );
}

function Question({
  question,
  width,
}: {
  question: FitQuestion;
  width: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const near = useNear(box);
  const fitted = useFitted(question);
  const drawn = fitted && "layout" in fitted ? fitted.layout : undefined;
  const heights = useFrameHeights(box, Boolean(drawn?.resources));
  const id = `fit-${question.key}`;
  const asked = [
    question.needs.length
      ? `Needs ${question.needs.map((need) => `“${need}”`).join(", ")}`
      : "Names no need",
    ...(question.searchQuery ? [`searches for “${question.searchQuery}”`] : []),
  ].join(" and ");
  const over = question.resources.join(", ");
  return (
    <section className={styles.question} aria-labelledby={id}>
      <h2 className={styles.heading} id={id}>
        {question.asked}
      </h2>
      <p className={styles.asked}>
        {asked}, over {over}.
      </p>
      {fitted && "failed" in fitted && (
        <p role="alert">This question could not be fitted: {fitted.failed}</p>
      )}
      {fitted && "fitted" in fitted && <Said fitted={fitted.fitted} />}
      <div
        ref={box}
        className={styles.box}
        // Another width chosen takes the box back from where its corner was dragged.
        style={{ width, ...heights }}
        // A layout of parts has a region's room, as a frame gives it; the Viewer has its own.
        data-room={drawn && !isViewer(drawn) ? "" : undefined}
        {...example(EXAMPLE)}
      >
        {near && drawn && <Drawn layout={drawn} />}
      </div>
    </section>
  );
}

/** What the fitter says of its layout: its rule, what it shows, and what it cannot. */
function Said({ fitted }: { fitted: Fitted }) {
  if (!fitted.ok) return <p role="alert">{fitted.says}</p>;
  return (
    <dl className={styles.said}>
      <dt>Rule</dt>
      <dd>{fitted.rule}</dd>
      <dt>Shows</dt>
      <dd>{fitted.says}</dd>
      {fitted.unmet?.map(({ need, says }) => (
        <React.Fragment key={need}>
          <dt>Cannot meet “{need}”</dt>
          <dd>{says}</dd>
        </React.Fragment>
      ))}
      {fitted.unknown?.map(({ need, says }) => (
        <React.Fragment key={need}>
          <dt>Does not know “{need}”</dt>
          <dd>{says}</dd>
        </React.Fragment>
      ))}
      {fitted.notes.length > 0 && (
        <>
          <dt>Notes</dt>
          {fitted.notes.map((note) => (
            <dd key={note}>{note}</dd>
          ))}
        </>
      )}
    </dl>
  );
}

/** The layout, over one resource, or once for each of several, side by side. */
function Drawn({ layout }: { layout: Layout }) {
  const loaded = useClover(layout);
  if (!loaded) return null;
  if (!layout.resources)
    return (
      <DrawnLayout
        layout={layout}
        loaded={loaded}
        url={layout.resource!}
        viewerStyle={FRAME_HEIGHTS}
      />
    );
  return (
    <div style={BESIDE}>
      {layout.resources.map((url) => (
        <div key={url}>
          <DrawnLayout
            layout={layout}
            loaded={loaded}
            url={url}
            viewerStyle={FRAME_HEIGHTS}
          />
        </div>
      ))}
    </div>
  );
}
