/*
 * A checked layout as the elements the viewer app builds (`wire.ts`).
 *
 * The engine writes a checked layout as a tree, the one its code is written from
 * (`treeOf`, which a docs page's preview draws too). Each element here says what that
 * tree's HTML says: its name, each attribute's value as the docs' HTML writer gives it
 * (`htmlValue`), and its style as CSS writes it (`cssProperty`). So what a conversation
 * shows is what `clover_compose_layout`'s HTML would, built by name and never parsed
 * from markup.
 */
import { type CodeNode, type CodeTree, cssProperty, htmlValue } from "./engine";
import type { View, ViewElement } from "./wire";

const elementOf = (node: CodeNode, url: string): ViewElement => {
  const attrs: Record<string, string> = {};
  const style: [string, string][] = [];
  for (const attribute of node.attrs) {
    for (const entry of attribute.style ?? [])
      if (entry.value !== undefined)
        style.push(cssProperty(entry.name, entry.value));
    const said = htmlValue(attribute, url);
    if (said !== undefined)
      attrs[attribute.attribute] = said === true ? "" : said;
  }
  const children = (node.children ?? []).map((child) => elementOf(child, url));
  return {
    tag: node.html,
    ...(Object.keys(attrs).length > 0 && { attrs }),
    ...(style.length > 0 && { style }),
    ...(children.length > 0 && { children }),
  };
};

/** The elements a layout's tree says, in its order. */
export const viewOf = (tree: CodeTree): View => ({
  elements: tree.nodes.map((node) => elementOf(node, tree.url)),
});
