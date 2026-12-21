"use client";

import React from "react";

import { example } from "docs/lib/example";

import styles from "./Agents.module.css";
import { useChosen } from "./chosen";
import { EXAMPLES } from "./focuses";
import { CloverMark } from "./Talk";
import type { Way } from "./ways";

type Scene = Way["scene"];

/** A line of words, as a diagram has one: a bar, so much of its row long. */
function Bar({ long, ink }: { long: number; ink?: string }) {
  return (
    <span
      className={styles.sceneBar}
      data-ink={ink}
      style={{ inlineSize: `${long}%` }}
    />
  );
}

/** A window's three dots, at its head. */
const Dots = () => (
  <span className={styles.sceneDots}>
    <span />
    <span />
    <span />
  </span>
);

/** One of Clover's tools at work, as a conversation shows a call: its mark and title. */
const Tool = ({ title }: { title: string }) => (
  <span className={styles.scenePill}>
    <CloverMark />
    {title}
  </span>
);

/**
 * The example chosen, as Clover shows it there. Its picture is the picker's own, at the
 * same address, so it is in the browser's cache by the time a card is reached, and
 * another takes its place at once, the old put away first (`key`).
 */
function Shot({ picture }: { picture: string }) {
  return (
    <span className={styles.sceneShot}>
      {/* A static export, images unoptimized: next/image adds nothing. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img key={picture} src={picture} alt="" loading="lazy" decoding="async" />
    </span>
  );
}

interface Drawn {
  picture: string;
  tools: Scene["tools"];
}

/*
 * Each place, drawn with what a conversation on this page is drawn with: what a person
 * asks, a solid bubble at the end; a call, Clover's mark and its tool's title; and what
 * Clover shows, the example in a frame. Words that are not Clover's own names are bars.
 */
const PLACES: Record<Scene["place"], (drawn: Drawn) => React.ReactNode> = {
  /* A conversation with an assistant: what is asked, the call, and the example in it. */
  conversation: ({ picture, tools }) => (
    <>
      <span className={styles.sceneAsk}>
        <Bar long={100} />
        <Bar long={58} />
      </span>
      {tools.map((title) => (
        <Tool key={title} title={title} />
      ))}
      <Shot picture={picture} />
    </>
  ),
  /*
   * A coding agent in a terminal: what is asked of it, the call, and the code it writes,
   * in the editor's colors; and, over the terminal's corner, the page that code makes.
   */
  page: ({ picture, tools }) => (
    <>
      <span className={styles.sceneTerminal}>
        <Dots />
        <span className={styles.sceneRow}>
          <span className={styles.scenePrompt} />
          <Bar long={52} />
        </span>
        {tools.map((title) => (
          <Tool key={title} title={title} />
        ))}
        <span className={styles.sceneCode}>
          <span className={styles.sceneRow}>
            <Bar long={16} ink="keyword" />
            <Bar long={30} ink="property" />
          </span>
          <span className={styles.sceneRow} data-indent="">
            <Bar long={20} ink="tag" />
            <Bar long={24} ink="attr" />
          </span>
          <span className={styles.sceneRow} data-indent="">
            <Bar long={34} ink="string" />
          </span>
          <span className={styles.sceneRow}>
            <Bar long={8} ink="tag" />
          </span>
        </span>
      </span>
      <span className={styles.sceneWindow}>
        <Dots />
        <Shot picture={picture} />
      </span>
    </>
  ),
  /*
   * A page of these docs: its menu, its title and words, and the example in its frame,
   * where a preview goes; and, over its corner, the tools every page offers an agent.
   */
  docs: ({ picture, tools }) => (
    <>
      <span className={styles.sceneDocs}>
        <span className={styles.sceneMenu}>
          <Bar long={64} />
          <Bar long={100} />
          <Bar long={52} />
          <Bar long={84} />
          <Bar long={70} />
        </span>
        <span className={styles.sceneWords}>
          <Bar long={48} ink="title" />
          <Bar long={100} />
          <Bar long={72} />
          <Shot picture={picture} />
        </span>
      </span>
      <span className={styles.sceneTools}>
        {tools.map((title) => (
          <Tool key={title} title={title} />
        ))}
      </span>
    </>
  ),
  /*
   * A server of one's own: its tools, each a row, and with them Clover's Viewer, which
   * shows the example past the server's edge, in the conversation its tool was called
   * from.
   */
  server: ({ picture }) => (
    <span className={styles.sceneServer}>
      <span className={styles.sceneRow}>
        <span className={styles.sceneOwn} />
        <Bar long={56} />
      </span>
      <span className={styles.sceneRow}>
        <span className={styles.sceneOwn} />
        <Bar long={38} />
      </span>
      <span className={styles.sceneRow} data-shows="">
        <CloverMark />
        <Shot picture={picture} />
      </span>
    </span>
  ),
};

/**
 * A card's scene, in Use Clover MCP (`Ways.tsx`; Mat, 2026-12-19: "we need some offset
 * image or media for each of these. it can be the iiif resource that was selected above.
 * it should somehow relate, may in a diagram."): a small diagram of the place the card is
 * about, with the example chosen above in it (`chosen.ts`), so the same Manifest,
 * Collection or AnnotationPage is seen in each place Clover is used, and another as
 * another is chosen. Hokusai's until one is, and where scripts do not run.
 *
 * It says nothing its card's words do not, so it is decoration: out of the accessibility
 * tree and the page's Markdown (`aria-hidden`), its picture with no text alternative
 * (WCAG 1.1.1), and nothing in it takes focus. Its picture is sample material, so it is
 * marked as the picker is (`example()`, with no name: it is not read).
 */
export function WayScene({ place, tools }: Scene) {
  const chosen = useChosen();
  const { thumbnail } =
    EXAMPLES.find(({ key }) => key === chosen) ?? EXAMPLES[0];
  return (
    <div
      className={styles.wayScene}
      data-scene={place}
      aria-hidden="true"
      {...example()}
    >
      {PLACES[place]({ picture: thumbnail, tools })}
    </div>
  );
}
