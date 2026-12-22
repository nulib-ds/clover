import type { TokenKind } from "docs/lib/live-code";

/**
 * Each run's color in the editor, as Nextra's highlighter gives it (`--shiki-editor`):
 * the code writer's runs (`docs/lib/live-code.ts`), drawn by a live example's code
 * (`LiveCode.tsx`) and by AI + MCP's code answers (`docs/components/Agents/CodeLines.tsx`).
 */
export const COLOR: Record<TokenKind, string> = {
  keyword: "var(--editor-keyword)",
  string: "var(--editor-string)",
  tag: "var(--editor-tag)",
  attr: "var(--editor-attr)",
  punctuation: "var(--editor-punctuation)",
  number: "var(--editor-number)",
  property: "var(--editor-property)",
  comment: "var(--editor-faint)",
};
