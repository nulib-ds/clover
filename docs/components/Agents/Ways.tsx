import Link from "next/link";
import React from "react";

import { MCP_ADDRESS } from "docs/lib/mcp-server";

import styles from "./Agents.module.css";
import { CopyAddress } from "./CopyAddress";
import { marked } from "./Story";
import { WayScene } from "./WayScene";
import { WAYS } from "./ways";

/**
 * The server's address, to copy: under Use Clover MCP's words, the one thing of the setup
 * AI + MCP gives, as the homepage's Install gives its command, and gives once; and first
 * on Connect, whose steps are the rest.
 */
export function ServerAddress() {
  return (
    <div className={styles.serverAddress}>
      <CopyAddress address={MCP_ADDRESS} />
    </div>
  );
}

/**
 * Where Clover is used, the page's close: a card for each place (`ways.ts`), told as the
 * homepage tells the stories near its foot (Mat, 2026-12-19: "we don't need to go
 * conversation motif for this section. handle it more like the homepage cards near the
 * bottom."; a conversation with four small cards until then). A card is its label, who it
 * is for, as its heading's first words; its title, what to do and where, its action word
 * under the hero's stroke (`mark`; Mat, 2026-12-21: "place the clover underlne in the
 * heading under an important action word.", where a figure under its scene had it, "1
 * command", until then: "the numbers do not mean much."); its words; and its link to where
 * it is set up, an outlined call to action. Beside them, on alternate sides, is its scene
 * (`WayScene.tsx`; Mat, 2026-12-19: "we need some offset image or media for each of these.
 * it can be the iiif resource that was selected above. it should somehow relate, may in a
 * diagram."), a small diagram of the place the card is about with the example chosen
 * above in it. The two are the card's grid's areas, so the words come first in the page's
 * order whichever side they are on, and the scene is out of what is read. Where the card
 * is narrow they are one column, the scene over the words, as a card's picture is. A
 * container, so each card is sized by the page's column, never the window.
 * The cards are on the page's ground and the code editor's black in turn, the first on
 * the ground, as the homepage's stories are (`Homepage.tsx`; Mat, 2026-12-19: "Alternate
 * black", all four on the page's ground until then): the one black on AI + MCP, whose
 * conversations keep to the page's ground (Mat, 2026-12-18: "do not use black
 * background.").
 */
export function Ways() {
  return (
    <div className={styles.ways}>
      {WAYS.map(({ href, job, title, words, go, mark, scene }, index) => (
        <article
          key={href}
          className={styles.way}
          data-side={index % 2 ? "end" : "start"}
          data-tone={index % 2 ? "code" : "page"}
        >
          <div className={styles.wayText}>
            <h3 className={styles.wayTitle}>
              <span className={styles.storyLabel}>{job}</span>
              <span className={styles.visuallyHidden}>: </span>
              {marked(title, mark)}
            </h3>
            <p className={styles.wayWords}>{words}</p>
            <p className={styles.wayMore}>
              <Link href={href} className="cta-outline">
                {go}
                <span className="cta-arrow" aria-hidden="true">
                  →
                </span>
              </Link>
            </p>
          </div>
          <WayScene {...scene} />
        </article>
      ))}
    </div>
  );
}
