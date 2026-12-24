import { computed, onScopeDispose, ref, shallowRef, watch } from "vue";
import { playbackControl } from "../api/operations";
import type { PlaybackControl, PlaybackSession } from "../api/types";
import { chapterAt, chapterStepTarget, MAX_VOLUME } from "../utils/player";

/** What the user can set, by the session's own field names. The position is apart (`target`). */
interface Settable {
  paused: boolean;
  muted: boolean;
  volume: number;
  speed: number;
  subtitleDelay: number;
  subtitleTrackId: number | null;
  audioTrackId: number | null;
}
type Field = keyof Settable | "position";

/** Once mpv took a change, how long its report may take: the first look, then the last one. */
const SETTLE_MS = 400;
const GIVE_UP_MS = 2000;
/** A jump mpv hasn't shown after this long shows the loading sign. */
const SLOW_SEEK_MS = 400;
/** A jump is given up after this long, or when the video plays on elsewhere this long after mpv took it. */
const SEEK_GIVE_UP_MS = 30_000;
const SEEK_ELSEWHERE_MS = 1000;
/** How far from the asked position a report still is that jump's (mpv lands on a frame, then plays on). */
const SEEK_NEAR_SECONDS = 0.75;

/**
 * The player's controls. They show what the user asked for at once, and work from it: a second press on Pause is Play
 * and three presses on +10 s are 30 s, whatever mpv has reported by then. `session` is the one that runs (null: nothing
 * is sent), `shown` the one on screen.
 *
 * - What was asked is kept over the session's own values until mpv's report (a `playbackEvents` event) says the same,
 *   or for {@link GIVE_UP_MS} after mpv took it, or until the backend refuses it. The mutation's answer isn't used: the
 *   backend sends it when mpv takes the command, before mpv has reported the change.
 * - One change is on its way at a time, so they reach mpv in order. What is asked meanwhile waits, only the last value
 *   of each kind, and goes out together: a dragged slider or a held key never piles up.
 * - A jump is always to a position (`seekTo`), which mpv does to the frame; a relative one stops at the nearest
 *   keyframe. The clock and the seek bar stay on the asked position until mpv is there; `seeking` once that takes long.
 * - Before mpv is connected, what is asked waits for it.
 */
export function usePlayerControls(
  session: () => PlaybackSession | null,
  shown: () => PlaybackSession | null,
) {
  const error = ref<string | null>(null);
  const wanted = shallowRef<Partial<Settable>>({});
  const target = shallowRef<{ at: number; since: number; takenAt: number | null } | null>(null);
  /** Where it was paused, until mpv says it is. */
  const pausedAt = ref<number | null>(null);

  const waiting = new Set<Field>();
  /** Counts a field's changes, so a late timer leaves a newer one alone. */
  const version = new Map<Field, number>();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let sending = false;
  let disposed = false;

  const now = ref(Date.now());
  const ticker = setInterval(() => (now.value = Date.now()), 250);
  let reportedAt = Date.now();

  function later(ms: number, f: () => void) {
    const t = setTimeout(() => {
      timers.delete(t);
      f();
    }, ms);
    timers.add(t);
  }

  /** What the controls show: the session, with what the user asked for. */
  const view = computed(() => {
    const s = shown();
    return s ? { ...s, ...wanted.value } : null;
  });

  const paused = computed(() => view.value?.paused ?? false);
  const muted = computed(() => view.value?.muted ?? false);
  const volume = computed(() => view.value?.volume ?? 100);
  const speed = computed(() => view.value?.speed ?? 1);
  const subtitleDelay = computed(() => view.value?.subtitleDelay ?? 0);
  const subtitleTrackId = computed(() => view.value?.subtitleTrackId ?? null);
  const audioTrackId = computed(() => view.value?.audioTrackId ?? null);
  const duration = computed(() => shown()?.durationSeconds ?? null);
  const chapters = computed(() => shown()?.chapters ?? []);

  // mpv reports the position about once a second; between reports it moves with the clock while it plays
  const position = computed(() => {
    const s = shown();
    if (target.value) return target.value.at;
    if (!s || s.positionSeconds == null) return null;
    if (pausedAt.value !== null) return pausedAt.value;
    if (s.paused || s.buffering || !session()) return s.positionSeconds;
    const moved = ((now.value - reportedAt) / 1000) * s.speed;
    const at = s.positionSeconds + Math.min(Math.max(moved, 0), 2);
    return duration.value ? Math.min(at, duration.value) : at;
  });
  const chapter = computed(() => chapterAt(chapters.value, position.value));
  const seeking = computed(
    () => target.value !== null && now.value - target.value.since > SLOW_SEEK_MS,
  );

  function matches(field: keyof Settable): boolean {
    const s = shown();
    const a = wanted.value[field];
    const b = s?.[field];
    if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < 0.001;
    return (a ?? null) === (b ?? null);
  }

  function drop(field: Field) {
    if (field === "position") {
      target.value = null;
      return;
    }
    const next = { ...wanted.value };
    delete next[field];
    wanted.value = next;
    if (field === "paused") pausedAt.value = null;
  }

  function settle(field: keyof Settable, v: number) {
    later(SETTLE_MS, () => {
      if (version.get(field) !== v) return;
      if (matches(field)) drop(field);
      else later(GIVE_UP_MS - SETTLE_MS, () => version.get(field) === v && drop(field));
    });
  }

  /** Whether mpv's report is the jump that was asked for. */
  function arrived(): boolean {
    const t = target.value;
    const s = shown();
    if (!t || s?.positionSeconds == null) return false;
    const played = ((Date.now() - t.since) / 1000) * s.speed;
    const off = s.positionSeconds - t.at;
    return off >= -SEEK_NEAR_SECONDS && off <= SEEK_NEAR_SECONDS + (s.paused ? 0 : played);
  }

  watch(
    () => [shown()?.id, shown()?.positionSeconds, shown()?.paused] as const,
    ([id, at], [oldId, oldAt]) => {
      reportedAt = Date.now();
      now.value = reportedAt;
      if (shown()?.paused) pausedAt.value = null;
      const t = target.value;
      if (!t || id !== oldId || t.takenAt === null || waiting.has("position")) return;
      const elsewhere = at !== oldAt && Date.now() - t.takenAt > SEEK_ELSEWHERE_MS;
      if (arrived() || elsewhere) drop("position");
    },
    { flush: "sync" },
  );

  // Another session (the next episode, a retry): what was asked of the last one is over
  watch(
    () => shown()?.id,
    () => {
      waiting.clear();
      for (const f of version.keys()) version.set(f, version.get(f)! + 1);
      wanted.value = {};
      target.value = null;
      pausedAt.value = null;
      error.value = null;
    },
    { flush: "sync" },
  );

  /** mpv reports its volume as soon as it is connected. */
  const ready = computed(() => {
    const s = session();
    return s !== null && (s.volume != null || s.positionSeconds != null);
  });
  watch(ready, () => void flush());

  function change(fields: readonly Field[]): PlaybackControl {
    const c: PlaybackControl = {};
    const w = wanted.value;
    for (const f of fields) {
      if (f === "position" && target.value) c.seekTo = target.value.at;
      else if (f === "paused") c.pause = w.paused;
      else if (f === "muted") c.mute = w.muted;
      else if (f === "volume") c.volume = w.volume;
      else if (f === "speed") c.speed = w.speed;
      else if (f === "subtitleDelay") c.subtitleDelay = w.subtitleDelay;
      else if (f === "audioTrackId") c.audioTrack = w.audioTrackId ?? undefined;
      else if (f === "subtitleTrackId") {
        if (w.subtitleTrackId == null) c.subtitlesOff = true;
        else c.subtitleTrack = w.subtitleTrackId;
      }
    }
    return c;
  }

  async function flush() {
    const id = session()?.id;
    if (sending || disposed || !id || !ready.value || waiting.size === 0) return;
    const fields = [...waiting];
    waiting.clear();
    const versions = new Map(fields.map((f) => [f, version.get(f)!]));
    const current = (f: Field) => version.get(f) === versions.get(f);
    sending = true;
    try {
      await playbackControl(id, change(fields));
      error.value = null;
      for (const f of fields) {
        if (!current(f)) continue;
        if (f !== "position") settle(f, versions.get(f)!);
        else if (target.value) {
          target.value = { ...target.value, takenAt: Date.now() };
          if (arrived()) drop("position");
          else later(SEEK_GIVE_UP_MS, () => current(f) && drop(f));
        }
      }
    } catch (e) {
      if (session()?.id === id) {
        for (const f of fields) if (current(f)) drop(f);
        error.value = e instanceof Error ? e.message : String(e);
      }
    } finally {
      sending = false;
      void flush();
    }
  }

  function ask(field: Field) {
    version.set(field, (version.get(field) ?? 0) + 1);
    waiting.add(field);
    void flush();
  }

  function set<K extends keyof Settable>(field: K, value: Settable[K]) {
    if (!session()) return;
    if (field === "paused") pausedAt.value = value && !shown()?.paused ? position.value : null;
    wanted.value = { ...wanted.value, [field]: value };
    ask(field);
  }

  function seekTo(seconds: number) {
    if (!session() || position.value === null) return;
    const end = duration.value ?? Infinity;
    target.value = { at: Math.min(end, Math.max(0, seconds)), since: Date.now(), takenAt: null };
    now.value = Date.now();
    ask("position");
  }

  function setVolume(value: number) {
    const v = Math.min(MAX_VOLUME, Math.max(0, Math.round(value)));
    if (muted.value && v > 0) set("muted", false);
    set("volume", v);
  }

  onScopeDispose(() => {
    disposed = true;
    clearInterval(ticker);
    for (const t of timers) clearTimeout(t);
  });

  return {
    error,
    paused,
    muted,
    volume,
    speed,
    subtitleDelay,
    subtitleTrackId,
    audioTrackId,
    duration,
    position,
    chapters,
    chapter,
    seeking,
    togglePause: () => set("paused", !paused.value),
    toggleMute: () => set("muted", !muted.value),
    setVolume,
    setSpeed: (v: number) => set("speed", v),
    setSubtitleDelay: (v: number) => set("subtitleDelay", Math.round(v * 10) / 10),
    setSubtitleTrack: (id: number | null) => set("subtitleTrackId", id),
    setAudioTrack: (id: number) => set("audioTrackId", id),
    seekTo,
    seekBy: (seconds: number) => {
      if (position.value !== null) seekTo(position.value + seconds);
    },
    stepChapter: (step: 1 | -1) => {
      if (position.value === null) return;
      const at = chapterStepTarget(chapters.value, position.value, step);
      if (at !== null) seekTo(at);
    },
  };
}
