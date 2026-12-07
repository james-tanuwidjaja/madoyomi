import type { Episode, PlaybackTrack } from "../api/types";

/*
 * The player view's pure parts (episodes in the Madoyomi window): its keys, the clock, the previous and next
 * episode, and the track labels of its menus.
 */

/** The "skip" button: past an opening, as anime players do. */
export const SKIP_SECONDS = 85;
/** ← and →, J and L. */
export const SEEK_SMALL = 5;
export const SEEK_LARGE = 10;
/** ↑ and ↓, and the wheel. */
export const VOLUME_STEP = 5;
/** mpv's `volume-max`. */
export const MAX_VOLUME = 130;
/** Z and X. */
export const SUB_DELAY_STEP = 0.1;
/** The speed menu, and [ and ] step through it. */
export const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;
/** The controls hide after this long without the mouse or a key, while playing. */
export const CONTROLS_HIDE_MS = 3000;

export type PlayerAction =
  | { type: "togglePause" }
  | { type: "seekBy"; seconds: number }
  | { type: "volumeBy"; step: number }
  | { type: "toggleMute" }
  | { type: "toggleFullscreen" }
  | { type: "escape" }
  | { type: "episode"; step: 1 | -1 }
  | { type: "chapter"; step: 1 | -1 }
  | { type: "subtitleDelayBy"; seconds: number }
  | { type: "speedStep"; step: 1 | -1 }
  | { type: "speedReset" };

/**
 * What a key does in the player, or null for a key it leaves alone: Alt+← stays the app's back gesture
 * (useBackGestures), and keys with Ctrl or the Windows key are the app's or the system's.
 *
 * Space and K pause; ← → 5 s, J L 10 s, S skips 85 s; ↑ ↓ the volume, M mute; F fullscreen, Esc leaves it (or
 * closes a menu); Shift+N and Shift+P the next and previous episode, Page Down and Page Up the next and previous
 * chapter; Z and X the subtitle delay; [ ] and Backspace the speed; the media keys.
 */
export function playerKeyAction(
  e: Pick<KeyboardEvent, "key" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey">,
): PlayerAction | null {
  if (e.altKey || e.ctrlKey || e.metaKey) return null;
  switch (e.key) {
    case " ":
    case "k":
    case "K":
    case "MediaPlayPause":
      return { type: "togglePause" };
    case "ArrowLeft":
      return { type: "seekBy", seconds: -SEEK_SMALL };
    case "ArrowRight":
      return { type: "seekBy", seconds: SEEK_SMALL };
    case "j":
    case "J":
      return { type: "seekBy", seconds: -SEEK_LARGE };
    case "l":
    case "L":
      return { type: "seekBy", seconds: SEEK_LARGE };
    case "s":
    case "S":
      return { type: "seekBy", seconds: SKIP_SECONDS };
    case "ArrowUp":
      return { type: "volumeBy", step: VOLUME_STEP };
    case "ArrowDown":
      return { type: "volumeBy", step: -VOLUME_STEP };
    case "m":
    case "M":
      return { type: "toggleMute" };
    case "f":
    case "F":
      return { type: "toggleFullscreen" };
    case "Escape":
      return { type: "escape" };
    case "N":
      return e.shiftKey ? { type: "episode", step: 1 } : null;
    case "P":
      return e.shiftKey ? { type: "episode", step: -1 } : null;
    case "MediaTrackNext":
      return { type: "episode", step: 1 };
    case "MediaTrackPrevious":
      return { type: "episode", step: -1 };
    case "PageDown":
      return { type: "chapter", step: 1 };
    case "PageUp":
      return { type: "chapter", step: -1 };
    case "z":
    case "Z":
      return { type: "subtitleDelayBy", seconds: -SUB_DELAY_STEP };
    case "x":
    case "X":
      return { type: "subtitleDelayBy", seconds: SUB_DELAY_STEP };
    case "[":
      return { type: "speedStep", step: -1 };
    case "]":
      return { type: "speedStep", step: 1 };
    case "Backspace":
      return { type: "speedReset" };
    default:
      return null;
  }
}

/** "m:ss", or "h:mm:ss" from an hour; "--:--" while unknown. */
export function formatClock(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return "--:--";
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** The episodes before and after [episodeId] in the source's order (null at either end, or when it isn't listed). */
export function adjacentEpisodes(
  episodes: readonly Episode[],
  episodeId: number,
): { previous: Episode | null; next: Episode | null } {
  const current = episodes.find((e) => e.id === episodeId);
  if (!current) return { previous: null, next: null };
  let previous: Episode | null = null;
  let next: Episode | null = null;
  for (const e of episodes) {
    if (e.sourceOrder < current.sourceOrder && (!previous || e.sourceOrder > previous.sourceOrder))
      previous = e;
    if (e.sourceOrder > current.sourceOrder && (!next || e.sourceOrder < next.sourceOrder))
      next = e;
  }
  return { previous, next };
}

/** A track's label in the menus: its title, else its language, else "Track n"; the file's own are marked. */
export function trackLabel(track: PlaybackTrack): string {
  const name = track.title?.trim() || track.lang?.trim() || `Track ${track.id}`;
  const lang = track.title?.trim() && track.lang?.trim() ? ` (${track.lang.trim()})` : "";
  return `${name}${lang}`;
}

/** The speed after a step through {@link SPEEDS} from [speed] (a speed between two steps goes to the next one). */
export function stepSpeed(speed: number, step: 1 | -1): number {
  if (step > 0) return SPEEDS.find((s) => s > speed + 1e-9) ?? SPEEDS[SPEEDS.length - 1];
  return [...SPEEDS].reverse().find((s) => s < speed - 1e-9) ?? SPEEDS[0];
}

/** The volume after a step, within 0 and {@link MAX_VOLUME}. */
export function stepVolume(volume: number | null, step: number): number {
  return Math.min(MAX_VOLUME, Math.max(0, Math.round((volume ?? 100) + step)));
}

/** "+0.3 s", "−1.2 s", "0 s": the subtitle delay. */
export function formatDelay(seconds: number): string {
  const v = Math.round(seconds * 10) / 10;
  if (v === 0) return "0 s";
  return `${v > 0 ? "+" : "−"}${Math.abs(v).toFixed(1)} s`;
}
