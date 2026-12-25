import { sizeBoxes } from "../ui/sizeBox";
import { standIn } from "./inertStandIn";

/** Stands in for each thing the browser lacks, and for nothing it has (`needStandIns.ts`). */
export function standIns() {
  if (!("inert" in HTMLElement.prototype)) standIn();
  sizeBoxes();
}
