import type React from "react";
import { Children, isValidElement } from "react";
import { useMDXComponents as getThemeComponents } from "nextra-theme-docs";

import { CodeBlock } from "docs/components/CodeBlock";
import { CodeSwitch } from "docs/components/CodeSwitch";
import { ScrollTable } from "docs/components/ScrollTable";

/*
 * The components MDX renders with: the docs theme's, but for tables, which scroll in a
 * box a keyboard can reach (`ScrollTable`), code, which keeps its language as a class
 * (`language-jsx`), as the page's Markdown reads it (`scripts/build-agent-docs.mjs`):
 * Nextra's drops it, and a code block, which keeps its language.
 */
const themeComponents = getThemeComponents();
const ThemeCode = themeComponents.code as React.ComponentType<
  React.ComponentProps<"code">
>;
const ThemePre = themeComponents.pre as React.ComponentType<
  React.ComponentProps<"pre"> & { "data-language"?: string }
>;

/*
 * A code block, drawn as the homepage's editor draws code, or its install a command
 * (`CodeBlock`), its fence's language kept on it (`data-lang`; Nextra's takes
 * `data-language` for its icon and drops it), which its head shows (`docs/styles/code.css`),
 * and its lines counted, so an example's long code is cut short as the page is drawn.
 */
function Pre(
  props: React.ComponentProps<"pre"> & { "data-language"?: string },
) {
  return (
    <CodeBlock lang={props["data-language"]} lines={linesOf(props.children)}>
      <ThemePre {...props} data-lang={props["data-language"]} />
    </CodeBlock>
  );
}

/** A fence's lines: the elements in its `code`, a `span` a line as Shiki writes them. */
function linesOf(children: React.ReactNode) {
  const code = Children.toArray(children).find(isValidElement) as
    | React.ReactElement<{ children?: React.ReactNode }>
    | undefined;
  return code
    ? Children.toArray(code.props.children).filter(isValidElement).length
    : 0;
}

function Code({
  "data-language": language,
  className,
  ...props
}: React.ComponentProps<"code"> & { "data-language"?: string }) {
  const named = language ? `language-${language}` : undefined;
  return (
    <ThemeCode
      {...props}
      className={[className, named].filter(Boolean).join(" ") || undefined}
    />
  );
}

/*
 * The docs' code switch under a page's description, where the page's loader puts it
 * (`withCodeSwitch`, `docs/lib/code-flavors.mjs`): out of search engines' snippets and the
 * docs' search, as it is on every page, and out of the page's Markdown
 * (`scripts/build-agent-docs.mjs`), which names each flavor over its code.
 */
function PageCodeSwitch() {
  return (
    <div
      className="docs-page-code"
      data-nosnippet=""
      data-pagefind-ignore="all"
    >
      <CodeSwitch />
    </div>
  );
}

export function useMDXComponents(components?: Record<string, unknown>) {
  return {
    ...themeComponents,
    table: ScrollTable,
    code: Code,
    pre: Pre,
    PageCodeSwitch,
    ...components,
  };
}
