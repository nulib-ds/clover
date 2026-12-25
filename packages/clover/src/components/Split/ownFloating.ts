/*
 * What a Split needs to float panes of its own, loaded once for the page as the first
 * such Split mounts (`loadOwnFloating`, `useFloats.ts`): the rules that say where its
 * panes lie (`floating.ts`), and the wash beside a floating pane and its close button
 * (`FloatParts.tsx`). A template's Split, handed its layout's own drawers (`float`),
 * floats none of its own and never loads it. `<clover-split>` imports it as it loads.
 */
export {
  attach,
  awaitsHost,
  coveredBy,
  handOver,
  into,
  isBare,
  keepClearOfBar,
  onOwnClose,
} from "./floating";
export { PaneClose, Wash } from "./FloatParts";
