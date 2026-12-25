<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useQuery } from "@tanstack/vue-query";
import { fetchChapterPages, prefetchChapterPages } from "../api/operations";
import type { ChapterPages } from "../api/types";
import { useBackendStore } from "../stores/backend";
import { useReaderStore } from "../stores/reader";
import { useShortcutsStore } from "../stores/shortcuts";
import { queryKeys } from "../composables/queryKeys";
import { useAutoHide } from "../composables/useAutoHide";
import { useAutoScroll } from "../composables/useAutoScroll";
import { useChapters, useManga } from "../composables/useEntries";
import { useFullscreen } from "../composables/useFullscreen";
import { useMangaReaderSettings } from "../composables/useMangaReaderSettings";
import { usePageLoader } from "../composables/usePageLoader";
import { usePageShape } from "../composables/usePageShape";
import { useReaderDownloads } from "../composables/useReaderDownloads";
import { useReadingProgress } from "../composables/useReadingProgress";
import {
  adjacentChapter,
  BEFORE,
  clampPosition,
  createWheelGate,
  isPage,
  nearEnd,
  NEXT_CHAPTER_PREFETCH_COUNT,
  parsePageQuery,
  prefetchRange,
  startPosition,
  step,
  wheelPixels,
  type NavResult,
  type ZoneAction,
} from "../utils/pagedNav";
import { createEdgeWheel, PAGE_GAP } from "../utils/webtoonNav";
import {
  doubleStep,
  isWide,
  pairPages,
  progressPage,
  spreadOf,
  spreadPages,
  spreadPagesToLoad,
} from "../utils/doublePage";
import {
  AUTO_SCROLL_KEY_STEP,
  AUTO_SCROLL_SPEED,
  PAGE_TIMER,
  PAGE_TIMER_KEY_STEP,
  stepInRange,
} from "../utils/autoScroll";
import { CONTROLS_HIDE_MS } from "../utils/player";
import { panOf, sideStep, worksInStrip, type ReaderShortcutId } from "../utils/readerShortcuts";
import { comboOf, keptByControl, withKeys } from "../utils/shortcuts";
import { BACKGROUND_COLORS, isStrip } from "../utils/readerSettings";
import ErrorNotice from "../components/ErrorNotice.vue";
import PlayerIcon from "../components/PlayerIcon.vue";
import PagedReader from "../components/reader/PagedReader.vue";
import ReaderControls from "../components/reader/ReaderControls.vue";
import ReaderSettings from "../components/reader/ReaderSettings.vue";
import ReaderStats from "../components/reader/ReaderStats.vue";
import WebtoonReader from "../components/reader/WebtoonReader.vue";

/*
 * The manga reader (steps 5, 6, 11–14): `/manga/:id/read/:chapterId?page=N`, outside the app shell.
 * It asks the source for the chapter's pages (upstream's `fetchChapterPages`, each time: image URLs may expire),
 * opens at `?page=`, else where reading stopped, and shows them in the paged mode. Clicks, keys and the wheel turn
 * the pages (utils/pagedNav.ts); past the last page is the next chapter, before the first the previous one. The page
 * shown is saved as the chapter's progress (useReadingProgress), and kept in the URL. The page loader fetches the
 * pages around the reader, at most 4 at a time, and the backend prefetches the next block and, near the end, the
 * next chapter's first pages.
 *
 * The two Long Strip modes (one `WebtoonReader`: they differ in the space between pages and in the size of a two-page
 * spread, so switching between them keeps the strip and its place). The strip reports the page
 * at its top as the position, and the pages to load around its viewport, which replace the paged ±N; the wheel
 * scrolls it natively, the keys scroll it by a line or a screen, and past its ends they open the next or previous
 * chapter. Switching modes keeps the page.
 *
 * The double-page mode (utils/doublePage.ts): the chapter in spreads of two pages (a wide page, and by
 * default the first, alone; "shift by one" pairs the first two); the position stays a page index and the spread that
 * holds it is shown, steps go spread by spread, progress counts the spread's last page. Zoom and pan in both paged
 * modes (PagedReader; Ctrl+wheel, the zoom shortcuts, and while zoomed the wheel and the arrows pan, Esc goes back to
 * fit).
 * The seamless next chapter: near a chapter's end (and on its "Previous chapter" panel) the next (previous) chapter's
 * page list is fetched ahead, so one more step past the panel opens it at once, in place; the wheel at the strip's
 * bottom (top) does so in the webtoon mode.
 *
 * The settings. The mode and the direction are the manga's own (its meta), else what its source states, else (the mode)
 * by its source's name, its pages and its genres, else the global defaults on this device (useMangaReaderSettings); the
 * reader waits for them before it shows a page. The first time a title opens, that includes a look at the shape of its
 * first pages (usePageShape, 3 s at most), which is then kept. The controls' mode and direction buttons save this manga's own;
 * Shift is for the session. The settings sheet (their Settings button) sets both. The page fit, the
 * strip's width, the background and the preload count are global: a fit that makes a page bigger than the window
 * scrolls it with the wheel and the keys before the page turns.
 *
 * The pages a neighbour opens on are held decoded ahead once its page list is in
 * (usePageLoader's `held`), so the step into it shows them in the first frame (live, the strip had 2–7 blank frames
 * there while the page decoded). Until the reader moves off the page a chapter opened on, progress saves that page,
 * not the double-page spread's last one, so reopening a chapter doesn't move its place forward.
 *
 * The controls (ReaderControls, styles/controls.css) have the player's two looks, by a setting of the reader's own:
 * over the page, or classic, with a strip above the page and a bar below it. They show while the mouse moves and hide
 * once it rests for 3 s (useAutoHide), at once when the reader moves on (a page turn, a scroll) and with a click in the
 * middle of the page; the classic ones only in fullscreen. The cursor hides with a resting mouse.
 *
 * Hands-free reading (useAutoScroll): its shortcut (Space), or its button, starts and pauses auto-scroll in the strips
 * and a timer that turns the page in Single and Double. It runs on through the chapters (or stops at a chapter's end, a
 * setting), and waits for a page that isn't loaded. A click in the middle, the settings sheet, the page slider, hiding
 * the window and switching between a strip and the paged modes pause it; the wheel, the keys and the side clicks move
 * the reader and it goes on from there. Its own moves leave the controls as they are, so the speed can be changed
 * meanwhile.
 *
 * The keys are the reader's shortcuts (utils/readerShortcuts.ts, changed in Settings) and Esc: it closes a menu, goes
 * back to fit, leaves fullscreen, then the reader.
 */
const props = defineProps<{ id: number; chapterId: number }>();

const route = useRoute();
const router = useRouter();
const backend = useBackendStore();
const reader = useReaderStore();
const shortcuts = useShortcutsStore();
const fullscreen = useFullscreen();

const manga = useManga(() => props.id);
const chapters = useChapters(() => props.id);
const settings = useMangaReaderSettings(
  () => props.id,
  () => manga.data.value ?? null,
);
const mode = computed(() => settings.mode.value);
const inStrip = computed(() => isStrip(mode.value));
const direction = computed(() => settings.direction.value);
/** The manga and its own settings are in (or couldn't be read): the mode won't change under the reader. */
const modeReady = computed(
  () =>
    settings.ready.value &&
    (manga.isSuccess.value || manga.isError.value) &&
    !(settings.wantsShape.value && shapeLook.looking.value),
);
const sheet = ref(false);
const theme = computed(() => {
  const b = BACKGROUND_COLORS[reader.prefs.background];
  return b.light
    ? {
        "--reader-bg": b.color,
        "--reader-fg": "#111",
        "--reader-muted": "rgb(0 0 0 / 60%)",
        "--reader-veil": "rgb(0 0 0 / 5%)",
        "--reader-line": "rgb(0 0 0 / 16%)",
      }
    : {
        "--reader-bg": b.color,
        "--reader-fg": "#fff",
        "--reader-muted": "rgb(255 255 255 / 60%)",
        "--reader-veil": "rgb(255 255 255 / 4%)",
        "--reader-line": "rgb(255 255 255 / 16%)",
      };
});
const pagesQuery = useQuery({
  queryKey: computed(() => queryKeys.chapterPages(props.chapterId)),
  queryFn: () => fetchChapterPages(props.chapterId),
  enabled: computed(() => backend.ready && props.chapterId > 0),
  // Every open asks the source again (its image URLs may have expired), and the chapter's progress must be fresh.
  staleTime: 0,
  gcTime: 0,
});

/**
 * The next and previous chapters' page lists, fetched ahead (near the end, on the "Previous chapter" panel), so that
 * going on into one shows it at once while its own query asks the source again. Kept only for this reader: a list
 * is dropped once its chapter has been read here, so its progress is never stale.
 */
const adjacent = shallowRef<ChapterPages[]>([]);
const adjacentAsked = new Set<number>();

function fetchAdjacent(id: number) {
  if (adjacentAsked.has(id)) return;
  adjacentAsked.add(id);
  fetchChapterPages(id).then(
    (d) => {
      if (adjacentAsked.has(id)) {
        adjacent.value = [...adjacent.value.filter((a) => a.chapter.id !== id), d].slice(-2);
      }
    },
    (e: unknown) => {
      adjacentAsked.delete(id);
      console.debug("couldn't fetch the page list ahead", id, e);
    },
  );
}

watch(
  () => props.chapterId,
  (_, left) => {
    adjacentAsked.delete(left);
    adjacent.value = adjacent.value.filter((a) => a.chapter.id !== left);
  },
);

/** The data for the chapter of the route (not the previous one while the next loads): its query's, else fetched ahead. */
const data = computed(() => {
  const d = pagesQuery.data.value;
  if (d && d.chapter.id === props.chapterId) return d;
  return adjacent.value.find((a) => a.chapter.id === props.chapterId) ?? null;
});
const pages = computed(() => data.value?.pages ?? []);
const pageCount = computed(() => pages.value.length);
const chapter = computed(() => data.value?.chapter ?? null);
const chapterName = computed(
  () =>
    chapter.value?.name ??
    chapters.data.value?.find((c) => c.id === props.chapterId)?.name ??
    "Chapter",
);
const mangaTitle = computed(() => manga.data.value?.title ?? "Manga");

const listChapter = computed(
  () => chapters.data.value?.find((c) => c.id === props.chapterId) ?? chapter.value,
);
/** The chapters in reading order, for the controls' list. */
const inOrder = computed(() =>
  [...(chapters.data.value ?? [])].sort((a, b) => a.sourceOrder - b.sourceOrder),
);
const previousChapter = computed(() =>
  listChapter.value ? adjacentChapter(chapters.data.value ?? [], listChapter.value, -1) : null,
);
const nextChapter = computed(() =>
  listChapter.value ? adjacentChapter(chapters.data.value ?? [], listChapter.value, 1) : null,
);
const neighbours = computed(() => ({
  hasPrevious: previousChapter.value !== null,
  hasNext: nextChapter.value !== null,
}));

/** Null until the chapter's pages are in; then a page index or a transition panel. */
const position = ref<number | null>(null);
/**
 * The page the chapter opened on, until the reader moves off it: it is what progress saves meanwhile, so
 * a reopened double-page spread doesn't save its other page as read. The pairing can differ from the last session
 * (Shift is for the session, and the sizes of the pages behind aren't known yet), and saving the spread's last page
 * on every reopen moved the place forward a page each time (live, 9 → 10 → 11).
 */
const opened = ref<number | null>(null);
watch(
  () => props.chapterId,
  () => {
    position.value = null;
    opened.value = null;
  },
);
watch(
  data,
  (d) => {
    if (!d || position.value !== null) return;
    position.value = startPosition(d.chapter, d.pages.length, parsePageQuery(route.query.page));
    opened.value = position.value;
  },
  { immediate: true },
);
watch(position, (p) => {
  if (opened.value !== null && p !== opened.value) opened.value = null;
});

/**
 * The webtoon strip's pages around its viewport, most urgent first (null in the paged mode, or before it reports),
 * With the chapter it reported them for: right after a step into the next chapter the old strip's window
 * would stand for the new pages, and the loader dropped the page held ahead as outside it.
 */
const webtoonWindow = ref<{ chapterId: number; pages: number[] } | null>(null);
// Not between the two strips: it is the same one, and it reports its window only when that changes.
watch(inStrip, () => {
  webtoonWindow.value = null;
});
/** The double-page mode's pages to load (the spread, the pages after it and before it). */
const doubleWindow = ref<number[] | null>(null);
/**
 * The pages the neighbours open on, once their page lists are fetched ahead: the next chapter's first page
 * (or where reading stopped in it) and the one after it, the previous chapter's last two. The loader holds them
 * decoded, so the step into a neighbour shows its page in the first frame.
 */
const heldPages = computed(() =>
  adjacent.value.flatMap((a) => {
    const n = a.pages.length;
    if (n === 0 || a.chapter.id === props.chapterId) return [];
    const back = a.chapter.id === previousChapter.value?.id;
    const at = back ? n - 1 : startPosition(a.chapter, n, null);
    return (back ? [at, at - 1] : [at, at + 1]).flatMap((i) => {
      const r = a.pages[i];
      return r ? [r] : [];
    });
  }),
);
/** The pages to look at before the mode is known (usePageShape); null when it isn't looking. */
const shapeSample = ref<number[] | null>(null);
const loader = usePageLoader({
  pages,
  position: () => position.value ?? 0,
  wanted: () =>
    shapeSample.value ??
    (inStrip.value
      ? webtoonWindow.value?.chapterId === props.chapterId
        ? webtoonWindow.value.pages
        : null
      : mode.value === "double"
        ? doubleWindow.value
        : null),
  ahead: () => reader.prefs.preload,
  held: heldPages,
});
const shapeLook = usePageShape({
  title: () => props.id,
  needed: () => settings.wantsShape.value,
  position,
  pageCount,
  size: (i) => {
    const s = loader.state(i);
    if (s?.status === "loaded") return loader.size(i) ?? null;
    return s?.status === "error" ? null : undefined;
  },
  onShape: settings.setShape,
});
watch(shapeLook.sample, (pages) => (shapeSample.value = pages), { immediate: true });

/** The double-page mode's spreads (null in the other modes): they change as the pages' sizes arrive. */
const spreadList = computed(() =>
  mode.value === "double"
    ? pairPages(pageCount.value, (i) => isWide(loader.size(i)), !reader.shift)
    : null,
);
const currentSpread = computed(() => {
  const p = position.value;
  return spreadList.value && p !== null && isPage(p, pageCount.value)
    ? spreadOf(spreadList.value, p)
    : null;
});
/** The pages on screen in the paged modes, in reading order (none on a panel). */
const viewPages = computed(() => {
  const p = position.value;
  if (p === null || !isPage(p, pageCount.value)) return [];
  return currentSpread.value ? spreadPages(currentSpread.value) : [p];
});
watch(
  [spreadList, position],
  ([list, p]) => {
    doubleWindow.value =
      list && p !== null ? spreadPagesToLoad(list, p, pageCount.value, reader.prefs.preload) : null;
  },
  { immediate: true },
);
/**
 * The page progress counts: the double-page spread's last page, else the position. Until the reader moves off the
 * page the chapter opened on, that page itself.
 */
const progressPosition = computed(() => {
  const p = position.value;
  if (p === null || !spreadList.value || p === opened.value) return p;
  return progressPage(spreadList.value, p, pageCount.value);
});
const pager = ref<InstanceType<typeof PagedReader> | null>(null);
const strip = ref<InstanceType<typeof WebtoonReader> | null>(null);
// Back after a restart: the pages that failed while it was away are fetched again by themselves.
watch(
  () => backend.ready,
  (ready) => {
    if (ready) loader.retryTransient();
  },
);
const progress = useReadingProgress({ chapter, pageCount, position: progressPosition });
// Download ahead and Delete after reading (Settings > Downloads)
useReaderDownloads({
  mangaId: () => props.id,
  chapterId: () => props.chapterId,
  settled: () => progress.settled(),
});

// ---------------------------------------------------------------------------------------------------------------
// The controls: shown or hidden

const look = computed(() => reader.prefs.look);
const menu = ref<InstanceType<typeof ReaderControls>["$props"]["menu"]>(null);
const { idle, wake, hide, onMove, onEnter, onLeave } = useAutoHide(CONTROLS_HIDE_MS);
const cursor = useAutoHide(CONTROLS_HIDE_MS);
/** The classic look's strip and bar have their own place, except in fullscreen. */
const canHide = computed(() => look.value === "over" || fullscreen.active.value);
const controlsHidden = computed(
  () => canHide.value && idle.value && !menu.value && !sheet.value && position.value !== null,
);

function onPointerMove(e: PointerEvent) {
  cursor.onMove(e);
  // A drag moves the page (or the page slider), it doesn't look for the controls
  if (e.buttons === 0) onMove(e);
}

function onEnterControls() {
  onEnter();
  cursor.onEnter();
}

function onLeaveControls() {
  onLeave();
  cursor.onLeave();
}

function toggleControls() {
  if (controlsHidden.value) wake();
  else {
    menu.value = null;
    hide();
  }
}

/** A click beside an open menu only closes it. */
function closeMenu(): boolean {
  if (!menu.value) return false;
  menu.value = null;
  wake();
  return true;
}

// Time to the first page shown (the dev stats).
const stats = ref(false);
let openedAt = performance.now();
const firstPageMs = ref<number | null>(null);
watch(
  () => props.chapterId,
  () => {
    openedAt = performance.now();
    firstPageMs.value = null;
  },
);
// By chapter: a page held ahead is in when the chapter opens, so "shown" alone wouldn't change.
watch(
  () => {
    const p = position.value;
    return p !== null && isPage(p, pageCount.value) && loader.state(p)?.status === "loaded"
      ? props.chapterId
      : null;
  },
  (shownIn) => {
    if (shownIn !== null && firstPageMs.value === null) {
      firstPageMs.value = Math.round(performance.now() - openedAt);
    }
  },
);

// The page in the URL, so a reload or a copied link opens it.
watch(position, (p) => {
  if (p === null || !isPage(p, pageCount.value)) return;
  const page = String(p + 1);
  if (route.query.page !== page) void router.replace({ query: { ...route.query, page } });
});

// ---------------------------------------------------------------------------------------------------------------
// Navigation

function goToChapter(chapterId: number, query: { page?: string } = {}) {
  return router.replace({ name: "reader", params: { id: props.id, chapterId }, query });
}

async function openChapter(to: "next" | "previous") {
  const target = to === "next" ? nextChapter.value : previousChapter.value;
  if (target) await goToChapter(target.id, to === "previous" ? { page: "last" } : {});
}

function apply(result: NavResult) {
  if (result.kind === "position") position.value = result.position;
  else if (result.kind === "chapter") void openChapter(result.to);
}

/** One page or spread on or back. A turn by the page timer (`auto`) leaves the controls as they are. */
function turn(delta: 1 | -1, auto = false) {
  if (position.value === null) return;
  if (!auto) hide();
  apply(
    spreadList.value
      ? doubleStep(spreadList.value, position.value, pageCount.value, delta, neighbours.value)
      : step(position.value, pageCount.value, delta, neighbours.value),
  );
}

function seek(index: number) {
  if (position.value === null) return;
  position.value = clampPosition(index, pageCount.value, neighbours.value.hasPrevious);
}

function back() {
  const state = window.history.state as { back?: unknown } | null;
  if (state?.back) router.back();
  else void router.replace({ name: "manga", params: { id: props.id } });
}

/** A click on the page (the middle of it in the paged modes): the controls, and it pauses auto-scroll. */
function onMenuClick() {
  if (closeMenu()) return;
  if (auto.running.value) {
    auto.pause();
    wake();
  } else toggleControls();
}

function onZone(action: ZoneAction) {
  if (action === "menu") onMenuClick();
  else if (!closeMenu()) turn(action === "next" ? 1 : -1);
}

/** In the strip: a line or a screen down or up, and past its end the next (or previous) chapter. */
function scrollStrip(kind: "line" | "screen", dir: 1 | -1) {
  if (strip.value?.scrollStep(kind, dir)) hide();
  else if (strip.value) void openChapter(dir > 0 ? "next" : "previous");
}

// ---------------------------------------------------------------------------------------------------------------
// Auto-scroll and the page timer

const atEndPanel = () => position.value !== null && position.value >= pageCount.value;
const auto = useAutoScroll({
  strip: () => inStrip.value,
  speed: () => reader.prefs.autoScrollSpeed,
  pageSeconds: () => reader.prefs.pageSeconds,
  scroll: (px) => strip.value?.autoScroll(px) ?? "waiting",
  pageState: () => {
    if (position.value === null || !modeReady.value || pager.value?.zoomed) return "waiting";
    if (atEndPanel()) return "end";
    return viewPages.value.every((i) => loader.state(i)?.status === "loaded") ? "shown" : "waiting";
  },
  turn: () => {
    if (!pager.value?.scrollable || !pager.value.scrollPage("screen", 1)) turn(1, true);
  },
  goesOn: () => reader.prefs.autoNextChapter && nextChapter.value !== null,
  nextChapter: () => void openChapter("next"),
  // Back at the window, the controls say that it is paused.
  onHidden: wake,
});

/** The shortcut (which hides the controls when it starts), or the button. From a chapter's end, into the next. */
async function toggleAutoScroll(hideControls: boolean) {
  if (auto.running.value) return auto.pause();
  if (position.value === null || !modeReady.value) return;
  if (hideControls) hide();
  // First the chapter, else it would stop at this one's end when it isn't to go on by itself.
  if (inStrip.value ? strip.value?.edges().bottom : atEndPanel()) await openChapter("next");
  auto.start();
}

// The timer starts over with each page shown; the strip and the paged modes don't share a pace.
watch(position, () => auto.restart());
watch(inStrip, () => auto.pause());

/** The page slider: jumping to a page pauses auto-scroll. */
function onSlider(index: number) {
  auto.pause();
  seek(index);
}

/** The slower and faster shortcuts; the controls show the new pace. */
function stepPace(faster: boolean) {
  const { autoScrollSpeed: speed, pageSeconds: seconds } = reader.prefs;
  const dir = faster ? 1 : -1;
  if (inStrip.value) {
    const v = stepInRange(speed, dir * AUTO_SCROLL_KEY_STEP, AUTO_SCROLL_SPEED);
    reader.set({ autoScrollSpeed: v });
  } else {
    const v = stepInRange(seconds, -dir * PAGE_TIMER_KEY_STEP, PAGE_TIMER);
    reader.set({ pageSeconds: v });
  }
  wake();
}

function openSheet() {
  auto.pause();
  menu.value = null;
  sheet.value = true;
}

function closeSheet() {
  sheet.value = false;
  wake();
  surface.value?.focus();
}

function onKey(event: KeyboardEvent) {
  if (sheet.value) {
    // The settings sheet is open: Esc closes it, the other keys are its own.
    if (event.key === "Escape") {
      event.preventDefault();
      closeSheet();
    }
    return;
  }
  if (event.defaultPrevented || keptByControl(event)) return;
  if (
    event.target instanceof HTMLElement &&
    event.target.matches("button, a") &&
    (event.key === " " || event.key === "Enter")
  ) {
    return;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    return onEscape();
  }
  if (import.meta.env.DEV && event.key === "`") {
    stats.value = !stats.value;
    return;
  }
  const id = shortcuts.find("reader", event)?.id as ReaderShortcutId | undefined;
  if (!id) {
    // A held key that doesn't repeat is still the reader's: Space would scroll the page
    const combo = event.repeat ? comboOf(event) : null;
    if (combo && shortcuts.owner("reader", combo)) event.preventDefault();
    return;
  }
  if (inStrip.value && !worksInStrip(id)) return;
  event.preventDefault();
  run(id);
}

function onEscape() {
  if (closeMenu()) return;
  if (pager.value?.zoomed) pager.value.resetZoom();
  else if (fullscreen.active.value) void fullscreen.exit();
  else back();
}

function run(id: ReaderShortcutId) {
  switch (id) {
    case "next":
    case "previous":
      return move("screen", id === "next" ? 1 : -1);
    case "down":
    case "up":
      if (!pan(id)) move("line", id === "down" ? 1 : -1);
      return;
    case "left":
    case "right":
      if (!pan(id)) turn(sideStep(id, direction.value));
      return;
    case "autoScroll":
      return void toggleAutoScroll(true);
    case "slower":
    case "faster":
      return stepPace(id === "faster");
    case "first":
      return seek(0);
    case "last":
      return seek(pageCount.value - 1);
    case "nextChapter":
      return void openChapter("next");
    case "previousChapter":
      return void openChapter("previous");
    case "controls":
      return toggleControls();
    case "fullscreen":
      return void fullscreen.toggle();
    case "zoomIn":
      return pager.value?.zoomStep(1);
    case "zoomOut":
      return pager.value?.zoomStep(-1);
    case "zoomReset":
      return pager.value?.resetZoom();
  }
}

/** While zoomed in, the arrows look around the page. False when it isn't zoomed. */
function pan(id: ReaderShortcutId): boolean {
  const dir = panOf(id);
  if (!dir || !pager.value?.zoomed) return false;
  pager.value.panStep(dir);
  return true;
}

/**
 * A line or a screen down (1) or up (-1): through the strip, or through a page bigger than the window (a fit other than
 * "fit screen"), at whose edge the page turns.
 */
function move(kind: "line" | "screen", dir: 1 | -1) {
  if (inStrip.value) return scrollStrip(kind, dir);
  if (pager.value?.scrollable && pager.value.scrollPage(kind, dir)) {
    auto.restart();
    return hide();
  }
  turn(dir);
}

const wheel = createWheelGate();
const edgeWheel = createEdgeWheel();
const pageEdgeWheel = createEdgeWheel();
function onWheel(event: WheelEvent) {
  if ((event.target as Element | null)?.closest?.("[data-reader-sheet], .controls-menu")) return;
  const dy = wheelPixels(event.deltaY, event.deltaMode, window.innerHeight);
  if (inStrip.value) {
    // The strip scrolls natively; at its bottom (top) a new gesture goes on into the next (previous) chapter.
    if (event.ctrlKey) {
      event.preventDefault();
      return;
    }
    const at = strip.value?.edges();
    if (!at) return;
    const edge = dy > 0 ? (at.bottom ? 1 : 0) : dy < 0 ? (at.top ? -1 : 0) : 0;
    const dir = edgeWheel.push(dy, performance.now(), edge);
    if (dir) {
      // That notch opens the chapter; it doesn't also scroll the new strip.
      event.preventDefault();
      void openChapter(dir > 0 ? "next" : "previous");
    }
    return;
  }
  event.preventDefault();
  const p = pager.value;
  if (event.ctrlKey) {
    p?.zoomWheel(dy, event.clientX, event.clientY);
    return;
  }
  if (p?.zoomed) {
    const dx = wheelPixels(event.deltaX, event.deltaMode, window.innerWidth);
    if (event.shiftKey) p.pan(dx + dy, 0);
    else p.pan(dx, dy);
    return;
  }
  if (p?.scrollable) {
    // A page bigger than the window scrolls; a new gesture at its edge turns the page.
    const at = p.edges();
    const edge = dy > 0 ? (at.bottom ? 1 : 0) : dy < 0 ? (at.top ? -1 : 0) : 0;
    const dir = pageEdgeWheel.push(dy, performance.now(), edge);
    if (dir) return turn(dir);
    const dx = wheelPixels(event.deltaX, event.deltaMode, window.innerWidth);
    if (event.shiftKey) p.pan(dx + dy, 0);
    else p.pan(dx, dy);
    auto.restart();
    hide();
    return;
  }
  const dir = wheel.push(dy, performance.now());
  if (dir) turn(dir);
}

/** A mouse click on a button doesn't take the focus from the reader (keyboard focus still reaches it). */
function keepFocus(event: MouseEvent) {
  if ((event.target as Element | null)?.closest("button")) event.preventDefault();
}

const backTitle = computed(() => withKeys(`Back to ${mangaTitle.value}`, ["Esc"]));

const surface = ref<HTMLElement | null>(null);
onMounted(() => {
  window.addEventListener("keydown", onKey);
  surface.value?.addEventListener("wheel", onWheel, { passive: false });
  surface.value?.focus();
  wake();
  cursor.wake();
});
onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKey);
  surface.value?.removeEventListener("wheel", onWheel);
});

// ---------------------------------------------------------------------------------------------------------------
// The backend prefetch

const prefetchedBlock = new Map<number, number>();
const prefetchedNext = new Set<number>();

function prefetch(chapterId: number, from: number, count: number) {
  prefetchChapterPages(chapterId, from, count).catch((e: unknown) =>
    console.debug("prefetch failed", chapterId, e),
  );
}

watch([position, data, nextChapter], ([p, d, next]) => {
  if (p === null || !d) return;
  const count = d.pages.length;
  const range = prefetchRange(p, count, reader.prefs.preload);
  if (range && prefetchedBlock.get(d.chapter.id) !== range.block) {
    prefetchedBlock.set(d.chapter.id, range.block);
    prefetch(d.chapter.id, range.from, range.count);
  }
  // The neighbours' page lists ahead, for the seamless transition.
  if (next && nearEnd(p, count)) fetchAdjacent(next.id);
  if (p === BEFORE && previousChapter.value) fetchAdjacent(previousChapter.value.id);
  if (next && nearEnd(p, count) && !prefetchedNext.has(d.chapter.id)) {
    prefetchedNext.add(d.chapter.id);
    prefetch(
      next.id,
      next.isRead ? 0 : Math.max(next.lastPageRead, 0),
      NEXT_CHAPTER_PREFETCH_COUNT,
    );
  }
});

// The window's title names the chapter.
watch(
  [chapterName, mangaTitle],
  ([c, m]) => {
    document.title = `${c} · ${m} · Madoyomi`;
  },
  { immediate: true },
);
</script>

<template>
  <div
    ref="surface"
    class="reader controls-layer"
    :class="[
      look,
      {
        full: fullscreen.active.value,
        'hide-controls': controlsHidden,
        resting: cursor.idle.value && !sheet,
      },
    ]"
    tabindex="-1"
    data-testid="reader"
    :data-position="position ?? ''"
    :data-mode="modeReady ? mode : ''"
    :data-background="reader.prefs.background"
    :style="theme"
    @pointermove="onPointerMove"
  >
    <header
      class="controls-bar top"
      data-testid="reader-top"
      @pointerenter="onEnterControls"
      @pointerleave="onLeaveControls"
      @focusin="wake"
      @mousedown="keepFocus"
    >
      <button
        type="button"
        class="btn btn-icon btn-plain"
        :title="backTitle"
        :aria-label="`Back to ${mangaTitle}`"
        data-action="reader-back"
        @click="back"
      >
        <PlayerIcon name="back" />
      </button>
      <h1 class="title">
        {{ mangaTitle }}
        <span class="chapter" data-testid="reader-chapter">{{ chapterName }}</span>
      </h1>
    </header>

    <div class="stage">
      <div v-if="pagesQuery.isError.value && !data" class="state">
        <ErrorNotice
          :title="`Couldn't open ${chapterName}`"
          :error="pagesQuery.error.value"
          @retry="pagesQuery.refetch()"
        />
        <button type="button" class="btn" @click="back">Back to {{ mangaTitle }}</button>
      </div>
      <p
        v-else-if="position === null || !modeReady"
        class="state muted"
        data-testid="reader-loading"
      >
        {{ backend.ready ? `Loading ${chapterName}\u2026` : "Waiting for the backend\u2026" }}
      </p>
      <WebtoonReader
        v-else-if="inStrip"
        :key="`strip-${chapterId}`"
        ref="strip"
        :position="position"
        :page-count="pageCount"
        :page-state="loader.state"
        :page-size="loader.size"
        :gap="mode === 'longstrip-manga' ? PAGE_GAP : 0"
        :wide-spreads="mode === 'longstrip-manga'"
        :max-width="reader.prefs.stripWidth"
        :preload="reader.prefs.preload"
        :chapter-name="chapterName"
        :manga-title="mangaTitle"
        :previous-name="previousChapter?.name ?? null"
        :next-name="nextChapter?.name ?? null"
        @position="position = $event"
        @window="webtoonWindow = { chapterId, pages: $event }"
        @menu="onMenuClick"
        @scrolled="hide"
        @retry="loader.retry"
        @next-chapter="openChapter('next')"
        @previous-chapter="openChapter('previous')"
        @back="back"
      />
      <PagedReader
        v-else
        :key="`paged-${chapterId}`"
        ref="pager"
        :position="position"
        :pages="viewPages"
        :page-count="pageCount"
        :direction="direction"
        :fit="reader.prefs.fit"
        :page-state="loader.state"
        :chapter-name="chapterName"
        :manga-title="mangaTitle"
        :previous-name="previousChapter?.name ?? null"
        :next-name="nextChapter?.name ?? null"
        @zone="onZone"
        @retry="loader.retry"
        @next-chapter="openChapter('next')"
        @previous-chapter="openChapter('previous')"
        @back="back"
      />
    </div>

    <footer
      class="controls-bar bottom"
      data-testid="reader-bottom"
      @pointerenter="onEnterControls"
      @pointerleave="onLeaveControls"
      @focusin="wake"
      @mousedown="keepFocus"
    >
      <ReaderControls
        v-model:menu="menu"
        :look="look"
        :position="position ?? 0"
        :page-count="pageCount"
        :direction="direction"
        :mode="mode"
        :shift="reader.shift"
        :spread="currentSpread"
        :chapters="inOrder"
        :chapter-id="chapterId"
        :has-previous="neighbours.hasPrevious"
        :has-next="neighbours.hasNext"
        :fullscreen="fullscreen.active.value"
        :running="auto.running.value"
        :speed="reader.prefs.autoScrollSpeed"
        :page-seconds="reader.prefs.pageSeconds"
        @seek="onSlider"
        @previous-chapter="openChapter('previous')"
        @next-chapter="openChapter('next')"
        @open-chapter="goToChapter($event)"
        @toggle-direction="settings.setDirection(direction === 'rtl' ? 'ltr' : 'rtl')"
        @set-mode="settings.setMode($event)"
        @toggle-shift="reader.toggleShift()"
        @toggle-fullscreen="fullscreen.toggle()"
        @open-settings="openSheet"
        @toggle-auto-scroll="toggleAutoScroll(false)"
        @set-speed="reader.set({ autoScrollSpeed: $event })"
        @set-page-seconds="reader.set({ pageSeconds: $event })"
      />
    </footer>

    <ReaderSettings
      v-if="sheet"
      :manga-title="mangaTitle"
      :own="settings.own.value"
      :mode="mode"
      :origin="settings.origin.value"
      :direction="direction"
      :fallback-mode="settings.fallbackMode.value"
      :fallback-direction="settings.fallbackDirection.value"
      :direction-stated="settings.directionStated.value"
      :error="settings.error.value"
      @set-mode="settings.setMode($event)"
      @set-direction="settings.setDirection($event)"
      @reset-manga="settings.reset()"
      @close="closeSheet"
    />

    <ReaderStats v-if="stats" :first-page-ms="firstPageMs" @close="stats = false" />

    <p v-if="progress.error.value" class="save-error" role="status" data-testid="save-error">
      Couldn't save your place in this chapter.
    </p>
    <p
      v-else-if="settings.error.value && !sheet"
      class="save-error"
      role="status"
      data-testid="manga-prefs-save-error"
    >
      Couldn't save this manga's reader settings.
    </p>
  </div>
</template>

<style scoped>
/* The controls themselves: styles/controls.css, shared with the player */
.reader {
  background: var(--reader-bg, #111);
  outline: none;
}

.reader.resting,
.reader.resting :deep(*) {
  cursor: none;
}

.stage {
  position: relative;
  display: flex;
  grid-row: 2;
  align-items: center;
  justify-content: center;
  min-width: 0;
  color: var(--reader-fg, #fff);
}

.over > .stage,
.full > .stage {
  position: absolute;
  /* the whole window, not its row */
  grid-row: auto;
  inset: 0;
}

/* A page is often white, so the shade behind the controls is darker than the player's */
.reader.over > .top {
  background: linear-gradient(rgb(0 0 0 / 84%), rgb(0 0 0 / 74%) 55%, transparent);
}

/* Clicks between the controls are the page's */
.reader.over > .top > .title {
  pointer-events: none;
}

.reader.over > .bottom {
  background: linear-gradient(transparent, rgb(0 0 0 / 76%) 40%, rgb(0 0 0 / 88%));
  pointer-events: none;
}

.reader.over > .bottom > :deep(*) {
  pointer-events: auto;
}

.reader.over.hide-controls > .bottom > :deep(*) {
  pointer-events: none;
}

/* One row, so the bar takes little of the page's height */
.reader.classic > .bottom {
  padding-block: 7px;
}

.chapter {
  margin-left: var(--space-2);
  color: var(--color-text-secondary);
  font-weight: var(--font-weight-regular);
}

.state {
  display: grid;
  justify-items: start;
  gap: var(--space-3);
  max-width: 560px;
  padding: var(--space-5);

  /* Buttons that read on the reader's own background, whatever the app's mode */
  --color-text: var(--reader-fg, #fff);
  --color-fill: color-mix(in srgb, var(--reader-fg, #fff) 10%, transparent);
  --color-fill-hover: color-mix(in srgb, var(--reader-fg, #fff) 16%, transparent);
}

.muted {
  color: var(--reader-muted, rgb(255 255 255 / 60%));
}

.save-error {
  position: absolute;
  top: 72px;
  z-index: 1;
  right: var(--space-4);
  margin: 0;
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-sm);
  background: var(--color-danger-surface);
  color: var(--color-danger);
}
</style>
