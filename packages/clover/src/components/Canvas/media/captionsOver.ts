/**
 * While any of `tips`, the popovers over the seek bar, shows, the captions stay over it:
 * how far the highest one's top is from the figure's foot, as `property`, which they keep
 * their foot over (`MediaBody.css`). Taken from the popovers alone, so a cue's own glide
 * never skews it; measured as they show, and again as their words change or wrap. Returns
 * what puts the captions back.
 */
export function keepCaptionsOver(property: string, tips: HTMLElement[]) {
  const figure = tips[0]?.closest<HTMLElement>(".clover-canvas");
  if (!figure) return undefined;
  const place = () => {
    const top = Math.min(...tips.map((tip) => tip.getBoundingClientRect().top));
    figure.style.setProperty(
      property,
      `${figure.getBoundingClientRect().bottom - top}px`,
    );
  };
  place();
  const observer = new ResizeObserver(place);
  tips.forEach((tip) => observer.observe(tip));
  return () => {
    observer.disconnect();
    figure.style.removeProperty(property);
  };
}
