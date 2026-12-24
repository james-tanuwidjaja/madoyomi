import type { Episode, PlaybackChapter, PlaybackTrack } from "../api/types";
import type { KeyPress, ShortcutAction } from "./shortcuts";

/*
 * The player view's pure parts (episodes in the Madoyomi window): its shortcuts, the clock, the previous and
 * next episode, its chapters, and the track labels of its menus.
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

/** How the player's controls are laid out: over the picture, or in a bar below it. */
export const PLAYER_LOOKS = ["over", "classic"] as const;
export type PlayerLook = (typeof PLAYER_LOOKS)[number];
export const LOOK_LABELS: Record<PlayerLook, string> = {
  over: "Over the picture",
  classic: "Classic",
};

/** The player's shortcuts with their default keys, in Settings' order (stores/shortcuts.ts keeps the user's). */
export const PLAYER_SHORTCUTS = [
  { id: "pause", label: "Play or pause", keys: ["Space", "K"], does: { type: "togglePause" } },
  {
    id: "back5",
    label: `Back ${SEEK_SMALL} seconds`,
    keys: ["ArrowLeft"],
    repeat: true,
    does: { type: "seekBy", seconds: -SEEK_SMALL },
  },
  {
    id: "forward5",
    label: `Forward ${SEEK_SMALL} seconds`,
    keys: ["ArrowRight"],
    repeat: true,
    does: { type: "seekBy", seconds: SEEK_SMALL },
  },
  {
    id: "back10",
    label: `Back ${SEEK_LARGE} seconds`,
    keys: ["J"],
    repeat: true,
    does: { type: "seekBy", seconds: -SEEK_LARGE },
  },
  {
    id: "forward10",
    label: `Forward ${SEEK_LARGE} seconds`,
    keys: ["L"],
    repeat: true,
    does: { type: "seekBy", seconds: SEEK_LARGE },
  },
  {
    id: "skip",
    label: `Skip ${SKIP_SECONDS} seconds (an opening)`,
    keys: ["S"],
    does: { type: "seekBy", seconds: SKIP_SECONDS },
  },
  {
    id: "volumeUp",
    label: "Volume up",
    keys: ["ArrowUp"],
    repeat: true,
    does: { type: "volumeBy", step: VOLUME_STEP },
  },
  {
    id: "volumeDown",
    label: "Volume down",
    keys: ["ArrowDown"],
    repeat: true,
    does: { type: "volumeBy", step: -VOLUME_STEP },
  },
  { id: "mute", label: "Mute", keys: ["M"], does: { type: "toggleMute" } },
  { id: "fullscreen", label: "Fullscreen", keys: ["F"], does: { type: "toggleFullscreen" } },
  {
    id: "nextEpisode",
    label: "Next episode",
    keys: ["Shift+N"],
    does: { type: "episode", step: 1 },
  },
  {
    id: "previousEpisode",
    label: "Previous episode",
    keys: ["Shift+P"],
    does: { type: "episode", step: -1 },
  },
  {
    id: "nextChapter",
    label: "Next chapter",
    keys: ["PageDown"],
    does: { type: "chapter", step: 1 },
  },
  {
    id: "previousChapter",
    label: "Previous chapter",
    keys: ["PageUp"],
    does: { type: "chapter", step: -1 },
  },
  { id: "slower", label: "Slower", keys: ["["], does: { type: "speedStep", step: -1 } },
  { id: "faster", label: "Faster", keys: ["]"], does: { type: "speedStep", step: 1 } },
  { id: "normalSpeed", label: "Normal speed", keys: ["Backspace"], does: { type: "speedReset" } },
  {
    id: "subtitlesEarlier",
    label: "Subtitles earlier",
    keys: ["Z"],
    repeat: true,
    does: { type: "subtitleDelayBy", seconds: -SUB_DELAY_STEP },
  },
  {
    id: "subtitlesLater",
    label: "Subtitles later",
    keys: ["X"],
    repeat: true,
    does: { type: "subtitleDelayBy", seconds: SUB_DELAY_STEP },
  },
] as const satisfies readonly (ShortcutAction & { does: PlayerAction })[];

export type PlayerShortcutId = (typeof PLAYER_SHORTCUTS)[number]["id"];

/** The keys that always do the same in the player: Esc and the media keys. */
export function fixedKeyAction(e: Pick<KeyPress, "key">): PlayerAction | null {
  switch (e.key) {
    case "Escape":
      return { type: "escape" };
    case "MediaPlayPause":
      return { type: "togglePause" };
    case "MediaTrackNext":
      return { type: "episode", step: 1 };
    case "MediaTrackPrevious":
      return { type: "episode", step: -1 };
    default:
      return null;
  }
}

/** What a shortcut does in the player. */
export function shortcutAction(id: string): PlayerAction | null {
  return PLAYER_SHORTCUTS.find((s) => s.id === id)?.does ?? null;
}

/** The chapter playing at [seconds]: its index, or null before the first one (or without chapters). */
export function chapterAt(
  chapters: readonly PlaybackChapter[],
  seconds: number | null,
): number | null {
  if (seconds === null) return null;
  // a seek to a chapter can land a frame before it
  let at: number | null = null;
  chapters.forEach((c, i) => {
    if (c.timeSeconds <= seconds + 0.1) at = i;
  });
  return at;
}

/** How far into a chapter "previous chapter" goes back to its start rather than to the one before, as in mpv. */
const CHAPTER_START_SECONDS = 5;

/** Where the next or previous chapter starts, from [seconds]; null when there is none that way. */
export function chapterStepTarget(
  chapters: readonly PlaybackChapter[],
  seconds: number,
  step: 1 | -1,
): number | null {
  const at = chapterAt(chapters, seconds);
  if (step > 0) return chapters[at === null ? 0 : at + 1]?.timeSeconds ?? null;
  if (at === null) return null;
  const start = chapters[at].timeSeconds;
  return seconds - start > CHAPTER_START_SECONDS ? start : (chapters[at - 1]?.timeSeconds ?? start);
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
