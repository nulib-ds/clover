// @vitest-environment node

import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Every Clover resource in AWS carries `Component = clover`, always (Mat, 2026-12-14:
 * "`clover` is the tag for all clover things, including what already exists.", then
 * "make it a rule for tag to always be `clover`"). The provider gives it to each
 * resource `terraform/` makes, merged after `var.tags`, and nothing else sets it, as a
 * resource's own `tags` would win over the provider's (`terraform/README.md`, "Tags").
 */
const folder = new URL("../../terraform/", import.meta.url);
const files = readdirSync(folder)
  .filter((name) => name.endsWith(".tf"))
  .map((name) => ({ name, text: readFileSync(new URL(name, folder), "utf8") }));

/**
 * A file's code as HCL reads it, line for line: its block comments and heredocs blanked
 * (`<<-EOT`, as the function's placeholder is), and on each line the words of a string
 * taken out, unless an `=` or `:` follows it, which makes it a key, then its comment.
 */
const codeOf = (text: string): string[] =>
  text
    .replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " "))
    .replace(/<<-?(\w+)\n[\s\S]*?\n[ \t]*\1[ \t]*$/gm, (heredoc) =>
      heredoc.replace(/[^\n]/g, " "),
    )
    .split("\n")
    .map((line) =>
      line
        // Each string from its opening quote, so none is read from another's end.
        .replace(/"(?:[^"\\\n]|\\.)*"/g, (string, at: number, whole: string) =>
          /^\s*[=:]/.test(whole.slice(at + string.length)) ? string : '""',
        )
        .replace(/(#|\/\/).*$/, ""),
    );

/** Whether a line of code gives the key `Component` a value, wherever on the line. */
const setsComponent = (code: string): boolean =>
  /(^|[{,\s])["']?Component["']?\s*[=:]/.test(code);

/** Each place a `.tf` file gives the key `Component` a value, comments and strings aside. */
const componentKeys = files.flatMap(({ name, text }) =>
  codeOf(text)
    .map((code, index) => ({ name, line: index + 1, code }))
    .filter(({ code }) => setsComponent(code))
    .map(({ name, line }) => ({
      name,
      line,
      text: text.split("\n")[line - 1],
    })),
);

describe("the Terraform's tags", () => {
  it("are read from every file of the folder", () => {
    expect(files.map(({ name }) => name)).toEqual(
      expect.arrayContaining(["main.tf", "mcp.tf", "variables.tf"]),
    );
  });

  it("find a Component set anywhere on a line, never in a comment or a string's words", () => {
    const sets = (text: string) => codeOf(text).some(setsComponent);
    for (const text of [
      '  Component = "clover",',
      '  mcp_tags = { Service = "mcp", Component = "mcp" }',
      '  tags = merge(local.mcp_tags, {Component="mcp"})',
      '  tags = { "Component" = "mcp" }',
      '  tags = { Component: "mcp" }',
    ])
      expect(sets(text), text).toBe(true);
    for (const text of [
      '  # Component = "mcp"',
      '  tags = local.mcp_tags # Component = "mcp"',
      '  /* Component = "mcp" */',
      '  error_message = "tagged Component = clover: leave Component out of tags."',
      '  description = "Component: the key every Clover resource carries"',
      '  ComponentName = "x"',
      '  MyComponent = "x"',
      '  content = <<-EOT\n    Component = "mcp"\n  EOT',
    ])
      expect(sets(text), text).toBe(false);
  });

  it("give Component = clover in one place, the provider's defaults", () => {
    expect(componentKeys).toEqual([
      expect.objectContaining({ name: "main.tf", text: expect.any(String) }),
    ]);
    expect(componentKeys[0].text).toMatch(/^\s*Component\s*=\s*"clover",?\s*$/);
    const main = files.find(({ name }) => name === "main.tf")!.text;
    expect(main).toMatch(/default_tags\s*\{\s*tags\s*=\s*local\.tags\s*\}/);
  });

  it("merge the tags of terraform.tfvars first, so none of them replaces Component", () => {
    const main = files.find(({ name }) => name === "main.tf")!.text;
    const merged = main.match(/^\s*tags\s*=\s*merge\(([\s\S]*?)\n\s*\)/m);
    expect(merged, "local.tags is a merge").not.toBeNull();
    const [first, ...rest] = merged![1]
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"));
    expect(first).toBe("var.tags,");
    expect(rest.join("\n")).toMatch(/Component\s*=\s*"clover"/);
  });

  it("refuse a Component in the tags of terraform.tfvars, in any case", () => {
    const variables = files.find(({ name }) => name === "variables.tf")!.text;
    const tags = variables.match(/variable "tags" \{[\s\S]*?\n\}/);
    expect(tags, "variable tags").not.toBeNull();
    expect(tags![0]).toMatch(
      /condition\s*=\s*!contains\(\[for key in keys\(var\.tags\) : lower\(key\)\], "component"\)/,
    );
  });
});
