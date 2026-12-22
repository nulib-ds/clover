"use client";

import React from "react";

import { ClipContext, CodeBlock } from "docs/components/CodeBlock";
import { COLOR } from "docs/lib/code-colors";
import type { Line } from "docs/lib/live-code";

/**
 * What comes back as code in AI + MCP's conversations (`served.ts`): a coding agent's
 * component, the summary an assistant is given, the line the server keeps. Drawn as every
 * code block on the site is (`CodeBlock`, `docs-code`): its language over it, Copy, its
 * lines numbered, each run in the editor's color, and cut to its first lines until its
 * button shows them all, as an example's code is. Light on a light page.
 */
export function CodeLines({ lang, lines }: { lang: string; lines: Line[] }) {
  return (
    <ClipContext.Provider value={true}>
      <CodeBlock lang={lang} lines={lines.length}>
        <pre data-lang={lang} tabIndex={0}>
          <code className={`nextra-code language-${lang}`}>
            {lines.map((line, index) => (
              <React.Fragment key={index}>
                {index > 0 && "\n"}
                <span>
                  {line.tokens.length === 0 ? " " : "  ".repeat(line.depth)}
                  {line.tokens.map((token, at) => (
                    <span
                      key={at}
                      style={
                        token.kind
                          ? ({
                              "--shiki-editor": COLOR[token.kind],
                            } as React.CSSProperties)
                          : undefined
                      }
                    >
                      {token.text}
                    </span>
                  ))}
                </span>
              </React.Fragment>
            ))}
          </code>
        </pre>
      </CodeBlock>
    </ClipContext.Provider>
  );
}
