import type { ReadingDirection } from "./pagedNav";
import type { ShortcutAction } from "./shortcuts";

/*
 * The reader's keyboard shortcuts with their default keys, in Settings' order (stores/shortcuts.ts keeps the user's).
 * One list for every reading mode: what moves a page in Single and Double scrolls the Long Strip modes. Left and Right
 * are sides of the screen, so they follow the reading direction. Esc isn't one of them: it always goes a step back.
 */
export const READER_SHORTCUTS = [
  {
    id: "next",
    label: "Next page, or a screen down",
    keys: ["PageDown", "S"],
    repeat: true,
  },
  {
    id: "previous",
    label: "Previous page, or a screen up",
    keys: ["PageUp", "Shift+S"],
    repeat: true,
  },
  {
    id: "left",
    label: "The page on the left (Single and Double)",
    keys: ["ArrowLeft"],
    repeat: true,
  },
  {
    id: "right",
    label: "The page on the right (Single and Double)",
    keys: ["ArrowRight"],
    repeat: true,
  },
  { id: "down", label: "Scroll down a little", keys: ["ArrowDown"], repeat: true },
  { id: "up", label: "Scroll up a little", keys: ["ArrowUp"], repeat: true },
  { id: "autoScroll", label: "Start or pause auto-scroll or the page timer", keys: ["Space"] },
  { id: "slower", label: "Slower auto-scroll or page timer", keys: [","], repeat: true },
  { id: "faster", label: "Faster auto-scroll or page timer", keys: ["."], repeat: true },
  { id: "first", label: "First page", keys: ["Home"] },
  { id: "last", label: "Last page", keys: ["End"] },
  { id: "nextChapter", label: "Next chapter", keys: ["]"] },
  { id: "previousChapter", label: "Previous chapter", keys: ["["] },
  { id: "controls", label: "Show or hide the controls", keys: ["M"] },
  { id: "fullscreen", label: "Fullscreen", keys: ["F"] },
  { id: "zoomIn", label: "Zoom in (Single and Double)", keys: ["Ctrl+=", "Ctrl++"], repeat: true },
  { id: "zoomOut", label: "Zoom out (Single and Double)", keys: ["Ctrl+-"], repeat: true },
  { id: "zoomReset", label: "Back to fit (Single and Double)", keys: ["Ctrl+0"] },
] as const satisfies readonly ShortcutAction[];

export type ReaderShortcutId = (typeof READER_SHORTCUTS)[number]["id"];

/** The shortcuts that do nothing in a strip: it has no sides, and no zoom. */
const PAGED_ONLY: readonly ReaderShortcutId[] = ["left", "right", "zoomIn", "zoomOut", "zoomReset"];

export function worksInStrip(id: ReaderShortcutId): boolean {
  return !PAGED_ONLY.includes(id);
}

/** Whether the page on that side is the next one (1) or the one before (-1). */
export function sideStep(side: "left" | "right", direction: ReadingDirection): 1 | -1 {
  return (side === "left") === (direction === "rtl") ? 1 : -1;
}

/** Which way a shortcut looks around a zoomed page (-1, 0 or 1 per axis), or null when it doesn't. */
export function panOf(id: ReaderShortcutId): { x: number; y: number } | null {
  switch (id) {
    case "left":
      return { x: -1, y: 0 };
    case "right":
      return { x: 1, y: 0 };
    case "up":
      return { x: 0, y: -1 };
    case "down":
      return { x: 0, y: 1 };
    default:
      return null;
  }
}
