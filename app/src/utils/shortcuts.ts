/*
 * Keyboard shortcuts the user can change: what a key press is called, which keys can't be given to a shortcut, and
 * how a shortcut's keys are written. The lists themselves belong to what they control (utils/player.ts);
 * stores/shortcuts.ts puts them together and keeps the user's changes.
 */

/** One action with its default keys, as {@link comboOf} names them. */
export interface ShortcutAction<Id extends string = string> {
  id: Id;
  label: string;
  keys: readonly string[];
  /** Whether a held key does it again and again. */
  repeat?: boolean;
}

export type KeyPress = Pick<KeyboardEvent, "key" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey"> &
  Partial<Pick<KeyboardEvent, "getModifierState">>;

/** How many keys one action can have. */
export const MAX_KEYS = 2;

/** Keys that are no shortcut by themselves. */
const NOT_KEYS = new Set([
  "",
  "Shift",
  "Control",
  "Alt",
  "AltGraph",
  "Meta",
  "CapsLock",
  "NumLock",
  "ScrollLock",
  "Dead",
  "Process",
  "Unidentified",
]);

/**
 * A key press's name: "K", "Space", "ArrowLeft", "Shift+N", "Ctrl+Alt+ArrowUp". Letters are upper case, whatever Caps
 * Lock says. A digit or a symbol is the character typed, without the Shift or AltGr some keyboards need for it, so "["
 * is the same shortcut on each. Null for a modifier alone, and with the Windows key.
 */
export function comboOf(e: KeyPress): string | null {
  if (e.metaKey || NOT_KEYS.has(e.key)) return null;
  const typed = e.key.length === 1 && e.key !== " ";
  const upper = typed && e.key.toUpperCase().length === 1 ? e.key.toUpperCase() : e.key;
  const symbol = typed && upper.toLowerCase() === upper;
  const altGr = symbol && (e.getModifierState?.("AltGraph") ?? false);
  const parts: string[] = [];
  if (e.ctrlKey && !altGr) parts.push("Ctrl");
  if (e.altKey && !altGr) parts.push("Alt");
  if (e.shiftKey && !symbol) parts.push("Shift");
  parts.push(e.key === " " ? "Space" : upper);
  return parts.join("+");
}

/** The key itself, without its modifiers ("+" included: "Ctrl++" is "+"). */
function baseKey(combo: string): string {
  return combo.replace(/^(Ctrl\+)?(Alt\+)?(Shift\+)?(?=.)/, "");
}

/** Why `combo` can't be a shortcut, or null when it can. */
export function reservedReason(combo: string): string | null {
  const key = baseKey(combo);
  if (key === "Escape") return "Esc always closes a menu or leaves fullscreen.";
  if (key === "Tab" || key === "Enter") return `${key} always moves to a button or presses it.`;
  if (/^(Media|Audio|Browser|Launch)/.test(key)) return "Media keys always do what they say.";
  if (combo === "Alt+ArrowLeft") return "Alt+Left always goes back.";
  if (combo === "Alt+F4") return "Alt+F4 always closes Madoyomi.";
  return null;
}

/** Whether a key press belongs to the control that has the focus: a slider's keys, a check box's, a text field's. */
export function keptByControl(e: KeyboardEvent): boolean {
  const target = e.target;
  if (!(target instanceof HTMLElement) || e.key === "Escape") return false;
  if (target instanceof HTMLInputElement && target.type === "range")
    return /^(Arrow|Page|Home|End)/.test(e.key);
  if (target instanceof HTMLInputElement && target.type === "checkbox") return e.key === " ";
  return target.matches("input, select, textarea");
}

const KEY_NAMES: Record<string, string> = {
  ArrowLeft: "Left",
  ArrowRight: "Right",
  ArrowUp: "Up",
  ArrowDown: "Down",
  PageUp: "Page Up",
  PageDown: "Page Down",
};

/** `combo` as people read it: "Shift+N", "Page Down". */
export function comboLabel(combo: string): string {
  const key = baseKey(combo);
  return combo.slice(0, combo.length - key.length) + (KEY_NAMES[key] ?? key);
}

/** A button's tooltip: its name, and its keys if it has any ("Pause (Space or K)"). */
export function withKeys(label: string, keys: readonly string[]): string {
  return keys.length ? `${label} (${keys.map(comboLabel).join(" or ")})` : label;
}

/** A list of keys read from storage: only names that can be shortcuts, each once. */
export function readKeys(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const keys = value.filter(
    (k): k is string => typeof k === "string" && k.length <= 40 && k !== "" && !reservedReason(k),
  );
  return [...new Set(keys)].slice(0, MAX_KEYS);
}
