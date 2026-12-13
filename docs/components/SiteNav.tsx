"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Logo from "docs/components/Logo";
import { currentOf, SITE_NAV } from "docs/lib/site-nav";

/*
 * The navbar's start, an entry point to the docs (Mat, 2026-12-13): the link home, and at
 * the row's end Viewer, Composing and AI + MCP (`docs/lib/site-nav.ts`), each marked where
 * its page, or a page under it, is the one shown. In the logo's place, which Nextra holds
 * first in the row, before its search, so the search comes after them, by the
 * repository's link (Mat, 2026-12-13: "align menu items right", "place search by github
 * icon"), for the keyboard as on screen (WCAG 2.4.3). The code switch, here until then,
 * is under each docs page's description (`PageCodeSwitch`, `mdx-components.tsx`; Mat,
 * 2026-12-13: "let's move this out of header for now", then "maybe move it down by the
 * templare toggle. under the description").
 */
export function SiteNav() {
  const pathname = usePathname() ?? "";
  return (
    <>
      {/* Named by its wordmark, "Clover IIIF", the words it shows (WCAG 2.5.3). */}
      <Link href="/" className="site-home">
        <Logo />
      </Link>
      <ul className="site-nav">
        {SITE_NAV.map(({ href, label }) => (
          <li key={href}>
            <Link href={href} aria-current={currentOf(pathname, href)}>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
