import { sizeBoxes } from "../ui/sizeBox";
import { standIn } from "./inertStandIn";
import { needStandIns } from "./needStandIns";
import { withoutInert } from "./testing/withoutInert";

vi.mock("./inertStandIn", () => ({ standIn: vi.fn() }));
vi.mock("../ui/sizeBox", () => ({ sizeBoxes: vi.fn() }));

const asked = async () => {
  needStandIns();
  await vi.dynamicImportSettled();
  return [standIn, sizeBoxes].map((each) => vi.mocked(each).mock.calls.length);
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

/*
 * Chrome 102 to 104 and Safari 15.5 have `inert` and no unit of a container's size, and
 * Firefox 110 and 111 the units and no `inert`.
 */
it("asks for nothing in a browser that has both, or cannot say", async () => {
  expect(await asked()).toEqual([0, 0]);
  vi.stubGlobal("CSS", { supports: () => true });
  expect(await asked()).toEqual([0, 0]);
});

it("sizes boxes where the browser has no units for that, its `inert` its own", async () => {
  vi.stubGlobal("CSS", { supports: () => false });
  expect(await asked()).toEqual([0, 1]);
});

it("stands in for `inert` where the browser has none", async () => {
  withoutInert();
  expect((await asked())[0]).toBe(1);
});
