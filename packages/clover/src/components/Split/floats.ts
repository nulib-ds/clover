/*
 * What a Split and the parts in it tell one another about floating (`floating.ts` has the
 * rules), kept by the Split's element. `Split` and `<clover-split>`, their panes, and a
 * Body or a Panel inside one, each find it from where they are in the page, so the React
 * components and the elements, which share no context, work as one. Apart from the rules
 * themselves, so a Body or a Panel outside a Split carries no more than this, and a
 * Split handed a layout's own drawers loads no rules at all (`ownFloating.ts`).
 */
import type { following } from "./useFollowFocus";

/**
 * What a pane says of floating (`SplitPane`'s `float`): `true` where the panes do not fit
 * side by side, `false` never, `"always"` at every width, or a width (`"48rem"`, `768`)
 * the Split must have for the pane to sit beside the others.
 */
export type SplitFloat = boolean | "always" | number | string;

/** What a pane asks for (`splitting.ts`'s `PaneSpec`): its width to start with, its limits. */
interface Spec {
  min?: number | string;
  max?: number | string;
  size?: number | string;
}

/** A pane floating over the others, as its drawer says: for its wash and its toggle. */
export interface Floater {
  /** The pane's `id`, which its toggle's `aria-controls` names. */
  id: string;
  /** The edge it comes from. */
  side: "start" | "end";
  /** The pane's `label`: its toggle's name. */
  label?: string;
  open: boolean;
  /** In the layout: open, or still sliding out. */
  shown: boolean;
  /** Open and slid in. */
  opened: boolean;
  /** Whether a Panel in it closes it: the pane then draws no close button of its own. */
  panel: boolean;
  setOpen(open: boolean): void;
  close(): void;
  /** Its Panel has nothing left to show: it goes, where it holds nothing else, focus to the Body. */
  leave(body: HTMLElement | null): void;
  /** The wash beside it: its element, for the drag that fades it. */
  scrim: { current: HTMLDivElement | null };
}

const SAME: (keyof Floater)[] = [
  "id",
  "side",
  "label",
  "open",
  "shown",
  "opened",
  "panel",
];

export class Floats {
  /** Counts each change, for `useSyncExternalStore`: what is read is read from here. */
  version = 0;
  private readonly listeners = new Set<() => void>();

  /** What each pane asks (`float`); `undefined`, by what it holds and its size. */
  readonly asks = new Map<HTMLElement, SplitFloat | undefined>();
  /** Each pane's size and limits, as it gave them. */
  readonly specs = new Map<HTMLElement, Spec>();
  /**
   * The Panels and Bodies each pane holds, at any depth (in a Split of its own too), which
   * say what a pane given no `float` is; and the Panels it holds itself (`closer`), each
   * with a close button that puts the pane away, so the pane draws none of its own.
   */
  readonly holds = new Map<
    HTMLElement,
    { panel: number; body: number; closer: number }
  >();
  /**
   * The panes that float over the others now, each with the edge it comes from: `null`
   * until measured (on the server too), and every pane beside the others until then.
   */
  over: ReadonlyMap<HTMLElement, "start" | "end"> | null = null;
  /**
   * Where the panes left in the row do not fit, the share of its width each takes, and
   * the bars between them go. Empty where they fit.
   */
  shares: ReadonlyMap<HTMLElement, number> = new Map();
  /** Each floating pane's drawer, by its pane. */
  readonly floaters = new Map<HTMLElement, Floater>();
  /** The Bodies that can draw the toggles among their controls: the first does. */
  readonly hosts: object[] = [];
  /**
   * The panes a toggle of the page's own names (`PanelToggle`'s `controls`), each with
   * how many: the Split draws no toggle for one, and the page's opens it over the others.
   */
  readonly toggled = new Map<HTMLElement, number>();
  /**
   * Those of them a toggle names itself, not what the pane holds: such a toggle shows and
   * hides the pane beside the others, so a `<clover-split-pane>` put away over them is
   * hidden beside them too.
   */
  readonly named = new Map<HTMLElement, number>();
  /**
   * How each of those toggles shuts its pane beside the others, as a press on it does:
   * the pane's handle, dragged on past the pane's narrowest, shuts it so (`shutter`).
   */
  private readonly shutters = new Map<HTMLElement, (() => void)[]>();
  /** Measures again, once a Split has attached (`floating.ts`). */
  arrange: (() => void) | null = null;
  /** One follow for all its drawers (`useFollowFocus`): a later one takes over. */
  follow: ReturnType<typeof following>["to"] | null = null;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getVersion = () => this.version;

  changed() {
    this.version += 1;
    this.listeners.forEach((listener) => listener());
  }

  /** A pane says how it floats, and its size and limits, until it goes. */
  ask(pane: HTMLElement, float: SplitFloat | undefined, spec: Spec) {
    this.asks.set(pane, float);
    this.specs.set(pane, spec);
    this.arrange?.();
    return () => {
      this.asks.delete(pane);
      this.specs.delete(pane);
      this.arrange?.();
    };
  }

  /**
   * A Panel or a Body says which pane it is in, until it goes: each pane around it, and
   * a Panel, as its `closer`, the nearest. What a pane holds says where it lies, so the
   * Split measures again; and a pane's first `closer`, or its last gone, is told to
   * whoever reads the floating, as the pane draws a close button of its own without one,
   * wherever it lies: a Panel drawn in a pane already over the others takes it over.
   */
  hold(pane: HTMLElement, what: "panel" | "body" | "closer") {
    const held = this.holds.get(pane) ?? { panel: 0, body: 0, closer: 0 };
    this.holds.set(pane, held);
    const settle = (count: number) => {
      const before = this.version;
      this.arrange?.();
      if (what === "closer" && held.closer === count && this.version === before)
        this.changed();
    };
    held[what] += 1;
    settle(1);
    return () => {
      held[what] -= 1;
      settle(0);
    };
  }

  /** A Body offers to draw the toggles, until it goes or can no longer. */
  claim(host: object) {
    this.hosts.push(host);
    this.changed();
    return () => {
      this.hosts.splice(this.hosts.indexOf(host), 1);
      this.changed();
    };
  }

  /**
   * A toggle of the page's own says which pane it opens, until it goes, whether it names
   * the pane `itself` or what the pane holds, and how a press on it shuts the pane beside
   * the others (`shut`), where it names the pane itself.
   */
  toggle(pane: HTMLElement, itself = true, shut?: () => void) {
    const counts = itself ? [this.toggled, this.named] : [this.toggled];
    for (const count of counts) count.set(pane, (count.get(pane) ?? 0) + 1);
    const shutters = itself && shut ? this.shutters : null;
    shutters?.set(pane, [...(shutters.get(pane) ?? []), shut!]);
    this.changed();
    return () => {
      for (const count of counts) {
        const left = (count.get(pane) ?? 1) - 1;
        if (left) count.set(pane, left);
        else count.delete(pane);
      }
      const others = shutters?.get(pane)?.filter((each) => each !== shut);
      if (others?.length) shutters!.set(pane, others);
      else shutters?.delete(pane);
      this.changed();
    };
  }

  /**
   * What shuts a pane beside the others as a press on a toggle of the page's that names
   * it does, or `undefined` where no such toggle names it.
   */
  shutter(pane: HTMLElement): (() => void) | undefined {
    return this.shutters.get(pane)?.[0];
  }

  /** Where a pane is: `undefined` until measured. */
  modeOf(pane: HTMLElement | null): "over" | "beside" | undefined {
    if (!this.over || !pane) return undefined;
    return this.over.has(pane) ? "over" : "beside";
  }

  /** A floating pane's drawer, as it changes; `null` as it stops floating. */
  report(pane: HTMLElement, floater: Floater | null) {
    const was = this.floaters.get(pane);
    if (!floater) {
      if (was && this.floaters.delete(pane)) this.changed();
      return;
    }
    this.floaters.set(pane, floater);
    if (!was || SAME.some((key) => was[key] !== floater[key])) this.changed();
  }

  /** The floating panes' drawers, in the panes' order. */
  drawers(): [HTMLElement, Floater][] {
    return [...this.floaters].sort(([a], [b]) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    );
  }

  /**
   * The drawers the Split draws a toggle for, among a Body's controls or on its own edge:
   * each floating pane's but one the page has a toggle of its own for.
   */
  untoggled(): Floater[] {
    return this.drawers()
      .filter(([pane]) => !this.toggled.has(pane))
      .map(([, floater]) => floater);
  }
}

const ALL = new WeakMap<Element, Floats>();

/** A Split's, made with it: the first to ask makes it. */
export function floatsOf(split: Element): Floats {
  let floats = ALL.get(split);
  if (!floats) ALL.set(split, (floats = new Floats()));
  return floats;
}

const isSplit = (element: Element | null | undefined): element is HTMLElement =>
  Boolean(
    element &&
      (element.classList.contains("clover-split") ||
        element.localName === "clover-split"),
  );

/** A Split's pane and its Split's floating, as a part in the pane finds them. */
export interface Around {
  floats: Floats;
  pane: HTMLElement;
}

/**
 * The pane an element is in (or is), and its Split's floating: `null` outside a Split.
 */
export function floatsAround(
  element: Element | null | undefined,
): Around | null {
  const pane = element?.closest<HTMLElement>(
    ".clover-split-pane, clover-split-pane",
  );
  const split = pane?.parentElement;
  return pane && isSplit(split) ? { floats: floatsOf(split), pane } : null;
}

/**
 * Every Split an element is in, the nearest first, each with its pane there: a Split in
 * a pane of another Split is in both.
 */
export function floatsChain(element: Element | null | undefined): Around[] {
  const chain: Around[] = [];
  for (
    let around = floatsAround(element);
    around;
    around = floatsAround(around.pane.parentElement?.parentElement)
  )
    chain.push(around);
  return chain;
}

/** The drawer of the pane an element is in (or is), while its Split floats it. */
export const floaterAround = (element: Element | null | undefined) => {
  const around = floatsAround(element);
  return around?.floats.floaters.get(around.pane);
};
