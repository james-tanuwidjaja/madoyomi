<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useQuery } from "@tanstack/vue-query";
import { fetchChapterPages, prefetchChapterPages } from "../api/operations";
import type { ChapterPages } from "../api/types";
import { useBackendStore } from "../stores/backend";
import { useReaderStore } from "../stores/reader";
import { queryKeys } from "../composables/queryKeys";
import { useAutoScroll } from "../composables/useAutoScroll";
import { useChapters, useManga } from "../composables/useEntries";
import { useFullscreen } from "../composables/useFullscreen";
import { useMangaReaderSettings } from "../composables/useMangaReaderSettings";
import { usePageLoader } from "../composables/usePageLoader";
import { useReaderDownloads } from "../composables/useReaderDownloads";
import { useReadingProgress } from "../composables/useReadingProgress";
import {
  adjacentChapter,
  BEFORE,
  clampPosition,
  createWheelGate,
  isPage,
  keyAction,
  nearEnd,
  NEXT_CHAPTER_PREFETCH_COUNT,
  parsePageQuery,
  prefetchRange,
  startPosition,
  step,
  wheelPixels,
  type KeyAction,
  type NavResult,
  type ZoneAction,
} from "../utils/pagedNav";
import {
  createEdgeWheel,
  PAGE_GAP,
  webtoonKeyAction,
  type WebtoonKeyAction,
} from "../utils/webtoonNav";
import {
  doubleStep,
  isWide,
  pairPages,
  progressPage,
  spreadOf,
  spreadPages,
  spreadPagesToLoad,
} from "../utils/doublePage";
import { panKeyDirection, zoomKeyAction } from "../utils/zoom";
import { BACKGROUND_COLORS, isStrip } from "../utils/readerSettings";
import ErrorNotice from "../components/ErrorNotice.vue";
import PagedReader from "../components/reader/PagedReader.vue";
import ReaderSettings from "../components/reader/ReaderSettings.vue";
import ReaderStats from "../components/reader/ReaderStats.vue";
import ReaderToolbar from "../components/reader/ReaderToolbar.vue";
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
 * modes (PagedReader; Ctrl+wheel, Ctrl+=/−/0, and while zoomed the wheel and the arrows pan, Esc goes back to fit).
 * The seamless next chapter: near a chapter's end (and on its "Previous chapter" panel) the next (previous) chapter's
 * page list is fetched ahead, so one more step past the panel opens it at once, in place; the wheel at the strip's
 * bottom (top) does so in the webtoon mode.
 *
 * The settings. The mode and the direction are the manga's own (its meta), else by its genres and its
 * source's name (the mode), else the global defaults on this device (useMangaReaderSettings); the reader waits for
 * them before it shows a page. The toolbar's mode and direction switches save this manga's own;
 * Shift is for the session. The settings sheet (the toolbar's Settings) sets both. The page fit, the
 * strip's width, the background and the preload count are global: a fit that makes a page bigger than the window
 * scrolls it with the wheel and the keys before the page turns.
 *
 * The pages a neighbour opens on are held decoded ahead once its page list is in
 * (usePageLoader's `held`), so the step into it shows them in the first frame (live, the strip had 2–7 blank frames
 * there while the page decoded). Until the reader moves off the page a chapter opened on, progress saves that page,
 * not the double-page spread's last one, so reopening a chapter doesn't move its place forward.
 *
 * Hands-free reading (useAutoScroll): Space, or the toolbar, starts and pauses auto-scroll in the strips and a timer
 * that turns the page in Single and Double. It runs on through the chapters (or stops at a chapter's end, a setting),
 * and waits for a page that isn't loaded. A click in the middle, the settings sheet, the page slider, hiding the
 * window and switching between a strip and the paged modes pause it; the wheel, the keys and the side clicks move the
 * reader and it goes on from there. Its own moves leave the toolbar as it is, so the speed can be changed meanwhile.
 */
const props = defineProps<{ id: number; chapterId: number }>();

const route = useRoute();
const router = useRouter();
const backend = useBackendStore();
const reader = useReaderStore();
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
  () => settings.ready.value && (manga.isSuccess.value || manga.isError.value),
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
const loader = usePageLoader({
  pages,
  position: () => position.value ?? 0,
  wanted: () =>
    inStrip.value
      ? webtoonWindow.value?.chapterId === props.chapterId
        ? webtoonWindow.value.pages
        : null
      : mode.value === "double"
        ? doubleWindow.value
        : null,
  ahead: () => reader.prefs.preload,
  held: heldPages,
});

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

const toolbar = ref(true);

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

async function openChapter(to: "next" | "previous") {
  const target = to === "next" ? nextChapter.value : previousChapter.value;
  if (!target) return;
  await router.replace({
    name: "reader",
    params: { id: props.id, chapterId: target.id },
    query: to === "previous" ? { page: "last" } : {},
  });
}

function apply(result: NavResult) {
  if (result.kind === "position") position.value = result.position;
  else if (result.kind === "chapter") void openChapter(result.to);
}

/** One page or spread on or back. A turn by the page timer (`auto`) leaves the toolbar as it is. */
function turn(delta: 1 | -1, auto = false) {
  if (position.value === null) return;
  if (!auto) toolbar.value = false;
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

/** A click on the page (the middle of it in the paged modes): the toolbar, and it pauses auto-scroll. */
function onMenuClick() {
  if (auto.running.value) {
    auto.pause();
    toolbar.value = true;
  } else toolbar.value = !toolbar.value;
}

function onZone(action: ZoneAction) {
  if (action === "menu") onMenuClick();
  else turn(action === "next" ? 1 : -1);
}

/** In the strip: a line or a screen down or up, and past its end the next (or previous) chapter. */
function scrollStrip(kind: "line" | "screen", dir: 1 | -1) {
  if (strip.value?.scrollStep(kind, dir)) toolbar.value = false;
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
  // Back at the window, the toolbar says that it is paused.
  onHidden: () => (toolbar.value = true),
});

/** Space (which hides the toolbar when it starts), or the toolbar's button. From a chapter's end, into the next. */
async function toggleAutoScroll(hideToolbar: boolean) {
  if (auto.running.value) return auto.pause();
  if (position.value === null || !modeReady.value) return;
  if (hideToolbar) toolbar.value = false;
  // First the chapter, else it would stop at this one's end when it isn't to go on by itself.
  if (inStrip.value ? strip.value?.edges().bottom : atEndPanel()) await openChapter("next");
  auto.start();
}

// The timer starts over with each page shown; the strip and the paged modes don't share a pace.
watch(position, () => auto.restart());
watch(inStrip, () => auto.pause());

/** The toolbar's slider: jumping to a page pauses auto-scroll. */
function onSlider(index: number) {
  auto.pause();
  seek(index);
}

function openSheet() {
  auto.pause();
  sheet.value = true;
}

function closeSheet() {
  sheet.value = false;
  surface.value?.focus();
}

function onKey(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null;
  if (sheet.value) {
    // The settings sheet is open: Esc closes it, the other keys are its own.
    if (event.key === "Escape") {
      event.preventDefault();
      closeSheet();
    }
    return;
  }
  const tag = target?.tagName;
  if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || target?.isContentEditable) {
    return;
  }
  if (tag === "BUTTON" && (event.key === " " || event.key === "Enter")) return;
  if (import.meta.env.DEV && event.key === "`") {
    stats.value = !stats.value;
    return;
  }
  if (!inStrip.value && (zoomKey(event) || scrollKey(event))) return;
  const action: KeyAction | WebtoonKeyAction | null = inStrip.value
    ? webtoonKeyAction(event)
    : keyAction(event, direction.value);
  if (!action) return;
  event.preventDefault();
  switch (action) {
    case "next":
      return turn(1);
    case "previous":
      return turn(-1);
    case "lineDown":
      return scrollStrip("line", 1);
    case "lineUp":
      return scrollStrip("line", -1);
    case "screenDown":
      return scrollStrip("screen", 1);
    case "screenUp":
      return scrollStrip("screen", -1);
    case "first":
      return seek(0);
    case "last":
      return seek(pageCount.value - 1);
    case "nextChapter":
      return void openChapter("next");
    case "previousChapter":
      return void openChapter("previous");
    case "autoScroll":
      if (!event.repeat) void toggleAutoScroll(true);
      return;
    case "menu":
      toolbar.value = !toolbar.value;
      return;
    case "fullscreen":
      return void fullscreen.toggle();
    case "escape":
      if (fullscreen.active.value) void fullscreen.exit();
      else back();
  }
}

/** The zoom keys in the paged modes, and while zoomed the arrows (pan) and Esc (back to fit). True when handled. */
function zoomKey(event: KeyboardEvent): boolean {
  const p = pager.value;
  if (!p) return false;
  const z = zoomKeyAction(event);
  if (z) {
    event.preventDefault();
    if (z === "zoomReset") p.resetZoom();
    else p.zoomStep(z === "zoomIn" ? 1 : -1);
    return true;
  }
  if (!p.zoomed) return false;
  const dir = panKeyDirection(event);
  if (dir) {
    event.preventDefault();
    p.panStep(dir);
    return true;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    p.resetZoom();
    return true;
  }
  return false;
}

/**
 * In the paged modes, a page bigger than the window (a fit other than "fit screen"): Down/Up scroll a line, S,
 * Page Down/Up a screen, through the page; at its edge they turn the page as usual. True when handled.
 */
function scrollKey(event: KeyboardEvent): boolean {
  const p = pager.value;
  if (!p?.scrollable || event.ctrlKey || event.altKey || event.metaKey) return false;
  let move: ["line" | "screen", 1 | -1] | null = null;
  const s = event.key === "s" || event.key === "S";
  if (event.key === "ArrowDown" && !event.shiftKey) move = ["line", 1];
  else if (event.key === "ArrowUp" && !event.shiftKey) move = ["line", -1];
  else if (event.key === "PageDown" || (s && !event.shiftKey)) move = ["screen", 1];
  else if (event.key === "PageUp" || (s && event.shiftKey)) move = ["screen", -1];
  if (!move || !p.scrollPage(move[0], move[1])) return false;
  auto.restart();
  event.preventDefault();
  toolbar.value = false;
  return true;
}

const wheel = createWheelGate();
const edgeWheel = createEdgeWheel();
const pageEdgeWheel = createEdgeWheel();
function onWheel(event: WheelEvent) {
  if ((event.target as Element | null)?.closest?.("[data-reader-sheet]")) return;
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
    toolbar.value = false;
    return;
  }
  const dir = wheel.push(dy, performance.now());
  if (dir) turn(dir);
}

const surface = ref<HTMLElement | null>(null);
onMounted(() => {
  window.addEventListener("keydown", onKey);
  surface.value?.addEventListener("wheel", onWheel, { passive: false });
  surface.value?.focus();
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
    class="reader"
    tabindex="-1"
    data-testid="reader"
    :data-position="position ?? ''"
    :data-mode="modeReady ? mode : ''"
    :data-background="reader.prefs.background"
    :style="theme"
  >
    <h1 class="visually-hidden">{{ chapterName }} · {{ mangaTitle }}</h1>

    <div v-if="pagesQuery.isError.value && !data" class="state">
      <ErrorNotice
        :title="`Couldn't open ${chapterName}`"
        :error="pagesQuery.error.value"
        @retry="pagesQuery.refetch()"
      />
      <button type="button" class="btn" @click="back">Back to {{ mangaTitle }}</button>
    </div>
    <p v-else-if="position === null || !modeReady" class="state muted" data-testid="reader-loading">
      {{ backend.ready ? `Loading ${chapterName}…` : "Waiting for the backend…" }}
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
      @scrolled="toolbar = false"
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

    <ReaderToolbar
      v-if="toolbar || position === null"
      :manga-title="mangaTitle"
      :chapter-name="chapterName"
      :position="position ?? 0"
      :page-count="pageCount"
      :direction="direction"
      :mode="mode"
      :shift="reader.shift"
      :spread="currentSpread"
      :has-previous="neighbours.hasPrevious"
      :has-next="neighbours.hasNext"
      :fullscreen="fullscreen.active.value"
      :running="auto.running.value"
      :speed="reader.prefs.autoScrollSpeed"
      :page-seconds="reader.prefs.pageSeconds"
      @back="back"
      @seek="onSlider"
      @previous-chapter="openChapter('previous')"
      @next-chapter="openChapter('next')"
      @toggle-direction="settings.setDirection(direction === 'rtl' ? 'ltr' : 'rtl')"
      @set-mode="settings.setMode($event)"
      @toggle-shift="reader.toggleShift()"
      @toggle-fullscreen="fullscreen.toggle()"
      @open-settings="openSheet"
      @toggle-auto-scroll="toggleAutoScroll(false)"
      @set-speed="reader.set({ autoScrollSpeed: $event })"
      @set-page-seconds="reader.set({ pageSeconds: $event })"
    />

    <ReaderSettings
      v-if="sheet"
      :manga-title="mangaTitle"
      :own="settings.own.value"
      :mode="mode"
      :origin="settings.origin.value"
      :direction="direction"
      :fallback-mode="settings.fallbackMode.value"
      :fallback-direction="settings.fallbackDirection.value"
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
.reader {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--reader-bg, #111);
  color: var(--reader-fg, #fff);
  outline: none;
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

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.save-error {
  position: absolute;
  top: 56px;
  right: var(--space-4);
  margin: 0;
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-sm);
  background: var(--color-danger-surface);
  color: var(--color-danger);
}
</style>
