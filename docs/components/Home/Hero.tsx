import React from "react";
import styles from "docs/components/Home/Home.module.css";
import { homeTagline } from "docs/lib/site";

/**
 * The hero: the page's headline, and the sentence that says what Clover does, sized by
 * the headline (Mat, 2026-10-25: its link to the docs removed).
 * The headline is `homeHeadline` (`docs/lib/site.ts`), set here in its two lines with
 * its stroke under "research and discovery" (Mat, 2026-12-13: "highlight reseearch and
 * discovery"), and the sentence is `homeTagline`.
 *
 * No call-to-action buttons. The playground sits directly below and is itself the
 * invitation, and the choice under it and the install panel further down each offer Get
 * started.
 */
const Hero: React.FC = () => (
  <header className={styles.hero}>
    <div className={styles.shell}>
      <h1 className={styles.headline}>
        <span className={styles.line}>An open IIIF viewer for</span>{" "}
        <span className={styles.line}>
          <span className={styles.mark}>research and discovery</span>.
        </span>
      </h1>
      <p className={styles.subtitle}>{homeTagline}</p>
    </div>
  </header>
);

export default Hero;
