import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import ChaptersMenu from "./ChaptersMenu";
import { arrowTo } from "../../ui/testing/radios";

const chapters = [
  { id: "a", label: "Arrival", start: 0, end: 30 },
  { id: "b", label: "Landing", start: 30, end: 60 },
  { id: "c", label: "Fire", start: 60, end: 90 },
];

function menu(overStill: boolean) {
  const onChapter = vi.fn();
  const onClose = vi.fn();
  render(
    <>
      <button id="chapters-trigger" type="button">
        Chapters
      </button>
      <ChaptersMenu
        id="chapters"
        triggerId="chapters-trigger"
        label="Chapters"
        chapters={chapters}
        element={null}
        onChapter={onChapter}
        overStill={overStill}
        onClose={onClose}
      />
    </>,
  );
  return { onChapter, onClose };
}

describe("ChaptersMenu", () => {
  // Titled at its top, as the annotations menu is, the title naming its group.
  it("shows its title, which names the group of chapters", () => {
    menu(false);
    const group = screen.getByRole("group", { name: "Chapters" });
    expect(group.querySelector("legend")).toHaveTextContent("Chapters");
    expect(group).not.toHaveAttribute("aria-label");
  });

  it("goes to each chapter the arrow keys reach while the recording is open", () => {
    const { onChapter, onClose } = menu(false);
    arrowTo(screen.getByRole("radio", { name: /Landing/ }));
    expect(onChapter).toHaveBeenCalledWith(30);
    // And stays open, to move on to the next.
    expect(onClose).not.toHaveBeenCalled();
  });

  // Space picks, as it does in the annotations menu and in Contents: there, and closed.
  it("goes there and closes on Space, as on Enter and a press", () => {
    const { onChapter, onClose } = menu(false);
    const fire = screen.getByRole("radio", { name: /Fire/ });
    fireEvent.keyDown(fire, { key: " " });
    expect(onChapter).toHaveBeenCalledTimes(1);
    expect(onChapter).toHaveBeenCalledWith(60);
    expect(onClose).toHaveBeenCalledWith(true);
  });

  /*
   * Over the recording's still, going to a chapter opens the recording and plays it:
   * looking through the names with the arrow keys never starts it (WCAG 3.2.2).
   */
  it("over the still, only marks what the arrow keys reach, and Enter goes there", () => {
    const { onChapter, onClose } = menu(true);
    const landing = screen.getByRole("radio", { name: /Landing/ });
    arrowTo(landing);
    expect(onChapter).not.toHaveBeenCalled();
    expect(landing).toBeChecked();
    fireEvent.keyDown(landing, { key: "Enter" });
    expect(onChapter).toHaveBeenCalledWith(30);
    expect(onClose).toHaveBeenCalledWith(true);
  });

  it("over the still, a press goes there at once", () => {
    const { onChapter, onClose } = menu(true);
    const fire = screen.getByRole("radio", { name: /Fire/ });
    fireEvent.pointerDown(fire.closest("label")!);
    fireEvent.click(fire);
    expect(onChapter).toHaveBeenCalledWith(60);
    expect(onClose).toHaveBeenCalledWith(true);
  });
});
