/*
 * Every page's frame: Nextra's docs theme around the pages in `content/`.
 *
 * The stylesheets: Nextra's first, then Clover's (@nulib/clover ships its own, and
 * consumers import it the same way), MapLibre's for the 4.x Map, and the site's own,
 * which outrank Nextra's where they meet. The 3.x pages' components
 * (`@samvera/clover-iiif`, from npm) inject their own styles.
 */
import "nextra-theme-docs/style.css";
import "@nulib/clover/styles.css";
import "@nulib/clover/templates.css";
import "maplibre-gl/dist/maplibre-gl.css";

import "docs/styles/fonts.css";
import "docs/styles/layout.css";
import "docs/styles/code.css";
import "docs/styles/tokens.css";

import type { Metadata } from "next";
import { Anchor, Head } from "nextra/components";
import { GitHubIcon } from "nextra/icons";
import { getPageMap } from "nextra/page-map";
import { Footer, Layout, Navbar } from "nextra-theme-docs";
import { SiteFooter } from "docs/components/SiteFooter";
import { CODE_FLAVOR_SCRIPT } from "docs/lib/code-flavor-script";
import { NoLastUpdated } from "docs/components/NoLastUpdated";
import React from "react";

import AgentTools from "docs/components/AgentTools";
import GoogleTagManager from "docs/components/GoogleTagManager";
import SiteEffects from "docs/components/SiteEffects";
import { SiteNav } from "docs/components/SiteNav";
import Subheader from "docs/components/Subheader";
import { pageMetadata, siteTitle, siteUrl } from "docs/lib/site";
import { tagManagerId } from "docs/lib/tag-manager";
import {
  WEBMCP_EDGE_ORIGIN_TRIAL,
  WEBMCP_ORIGIN_TRIAL,
} from "docs/lib/webmcp/origin-trial";
import { TOOLS_READY_SCRIPT } from "docs/lib/webmcp/ready";
import { agentTools } from "docs/lib/webmcp/tools";

export const metadata: Metadata = {
  ...pageMetadata({ route: "/" }),
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION?.trim() || undefined,
  },
  // The name a phone gives the site on its home screen.
  appleWebApp: { title: siteTitle },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const containerId = tagManagerId(process.env.NEXT_PUBLIC_GTM_ID);
  return (
    /*
     * The page's language, for screen readers and translation tools (WCAG 3.1.1). The site
     * is all in English.
     */
    <html lang="en" dir="ltr" suppressHydrationWarning>
      {/*
       * #0F62FE (the site's blue, Carbon's Blue 60) = hsl(219 99% 53%). Nextra bakes its
       * own lightness per utility and reads the hue and saturation, so the saturation is
       * set alongside the hue — left at its default of 100% the accent renders
       * fluorescent. Kept in step with `--accent-9` in docs/styles/tokens.css, as the
       * ground is with `--gray-1`.
       */}
      <Head
        color={{ hue: 219, saturation: 99 }}
        /*
         * The page's ground is the site's (`--gray-1` in docs/styles/tokens.css): Nextra's
         * own is #fafafa, which put a gray margin round the homepage and grayed the ground
         * under every part.
         */
        backgroundColor={{ light: "#ffffff", dark: "#111113" }}
      >
        {/*
         * The reader's choice of code, React or Web components, on the root before the
         * page paints (`docs/lib/code-flavor.ts`), so its CSS shows the chosen one from
         * the start.
         */}
        <script dangerouslySetInnerHTML={{ __html: CODE_FLAVOR_SCRIPT }} />
        {/*
         * Without scripts, an example's long code shows whole, as its button, which
         * shows the rest, cannot work (`CodeBlock.tsx`, `docs/styles/code.css`).
         */}
        <noscript>
          <style>{`.docs-code[data-clipped] pre code.nextra-code > span { display: block !important; } .docs-code > .docs-code-more { display: none; } .docs-code.docs-code.docs-code[data-clips] pre { padding-bottom: var(--clover-space-s, 0.618rem); }`}</style>
        </noscript>
        {/*
         * Chrome's and Edge's origin trials for WebMCP, once their tokens are registered:
         * readers' browsers then offer the page `document.modelContext`, for the agent
         * tools (AGENTS.md, "Agent tools (WebMCP)"). A browser ignores a token not its own.
         */}
        {[WEBMCP_ORIGIN_TRIAL, WEBMCP_EDGE_ORIGIN_TRIAL]
          .filter(Boolean)
          .map((token) => (
            <meta key={token} httpEquiv="origin-trial" content={token} />
          ))}
        {/*
         * An agent is asked to wait for the tools, which the page registers once it has
         * hydrated (`docs/lib/webmcp/ready.ts`): after the tokens, which turn WebMCP on.
         */}
        <script dangerouslySetInnerHTML={{ __html: TOOLS_READY_SCRIPT }} />
      </Head>
      <body>
        {process.env.NODE_ENV === "production" && containerId && (
          <GoogleTagManager containerId={containerId} siteUrl={siteUrl} />
        )}
        <Layout
          /*
           * Nextra's navbar, held at the top as ever, and under it the line saying whose
           * project Clover is, which is not held: it follows the navbar's sticky box rather
           * than sitting in it, so it scrolls away with the page. No settings of its own
           * (Mat, 2026-10-20): font and color are chosen on the homepage, in "Why
           * Clover", and appearance in the footer; the docs' code switch is under each
           * page's description (Mat, 2026-12-13; `mdx-components.tsx`). It is the way
           * into the docs (Mat, 2026-12-13): the link home, and at the row's end Viewer
           * and Composing (`SiteNav.tsx`, in the logo's place, so Nextra draws no link
           * home of its own; `site-nav.ts` says when AI + MCP joins them). Its
           * Documentation link stays hidden (`layout.css`).
           */
          navbar={
            <>
              {/*
               * After the links, the search, tucked into a round button
               * (`layout.css`), then the repository's link beside it (Mat, 2026-12-13:
               * "place search by github icon"), drawn as Nextra draws its own, which it
               * would put first, at the search button's size.
               */}
              <Navbar logo={<SiteNav />} logoLink={false}>
                <Anchor href="https://github.com/nulib-ds/clover">
                  <GitHubIcon height="24" aria-label="Project repository" />
                </Anchor>
              </Navbar>
              <Subheader />
            </>
          }
          footer={
            <Footer className="site-footer">
              <SiteFooter />
            </Footer>
          }
          pageMap={await getPageMap()}
          docsRepositoryBase="https://github.com/nulib-ds/clover/tree/main"
          /*
           * Nextra's appearance switch off, in the sidebar's foot, the phone's menu and the
           * band over the footer: the site's one is in the footer's links, on every page
           * (`ThemeSwitch.tsx`; Mat, 2026-10-21). Light and dark still work as before.
           */
          darkMode={false}
          nextThemes={{ defaultTheme: "light" }}
          /*
           * Off: Nextra 4's "Copy page" menu is new to the site and has not been checked
           * against WCAG 2.2 AA (AGENTS.md); bring it in through that check, not by default.
           */
          copyPageButton={false}
          // No previous and next page links at a page's foot (Mat, 2026-10-21).
          navigation={false}
          // In sentence case, as every heading is (DESIGN.md §8); Nextra's is "On This Page".
          toc={{ title: "On this page" }}
          lastUpdated={<NoLastUpdated />}
          sidebar={{
            /*
             * Off, so an opened folder stays open while focus moves through it. On, Nextra
             * closed it when focus passed from a page link to a nested folder's link, which
             * then sat in a closed folder, hidden from focus (docs/styles/layout.css).
             */
            autoCollapse: false,
            defaultMenuCollapseLevel: 1,
            toggleButton: true,
          }}
        >
          {children}
        </Layout>
        <SiteEffects />
        {/*
         * Tools for agents in the reader's browser (WebMCP; AGENTS.md, "Agent tools
         * (WebMCP)"), registered where it offers them: their definitions from the
         * catalog here, what they do loaded when first called.
         */}
        <AgentTools tools={agentTools()} />
      </body>
    </html>
  );
}
