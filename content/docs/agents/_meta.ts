import type { MetaRecord } from "nextra";

/*
 * AI + MCP's own page is its index, one long scroll as the homepage is, a conversation
 * all the way down (Mat, 2026-12-18: "think about how the homepage is one long scroll. I
 * want this page to be like that. there will be subpages for in-depth technical docs.");
 * under it, the in-depth pages, four at the most as Styling's rule has it (Mat, 2026-11-07:
 * "3-4 sub page is max. preferable 3"): Connect (every way to add the server, a first
 * Manifest, its tools by name, and running it yourself), Export (what was made in a
 * conversation, shared as a link, a page online or annotations at an address, with no
 * code; Mat, 2026-12-31), Build (for a developer: a layout as code, the guide in the
 * package, the tools on these pages, and a server of your own) and Privacy (what it sees,
 * reads and keeps).
 */
const meta: MetaRecord = {
  connect: "Connect",
  export: "Export",
  build: "Build",
  privacy: "Privacy",
};

export default meta;
