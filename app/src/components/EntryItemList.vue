<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { api } from "../api/client";
import type { MediaKind } from "../api/types";
import { useBackendStore } from "../stores/backend";
import { useItemListStore } from "../stores/itemList";
import {
  activeFilterCount,
  chapterProgress,
  filterItems,
  scanlators,
  sortItems,
  type ItemSortKey,
  type ListItem,
  type ProgressFilter,
} from "../utils/entryItems";
import { formatCount, formatDate } from "../utils/format";
import { progressShare, progressText } from "../utils/progress";
import AppIcon from "./AppIcon.vue";
import VirtualList from "./VirtualList.vue";

/**
 * An entry's episodes or chapters, behind EpisodeList and ChapterList: a sort (the source's order,
 * the number or the upload date, either way) and filters (watched/read, bookmarked, scanlator), over a VirtualList,
 * so a list of 1000+ rows keeps only what is in view in the DOM. The sort is kept per kind, the filters per entry
 * for the session (stores/itemList.ts). A row's actions come from the `actions` slot (EpisodeList: Play), and a
 * notice above the rows (an action's error) from the `notice` slot.
 *
 * With `selectable` (EpisodeList) each row has a checkbox: Shift+click selects a range of the rows
 * as shown, and a bar above the rows shows the count, the `bulk-actions` slot (with the selected ids), "Select all
 * shown" and Clear. The selection (`v-model:selected`, ids) is cleared when the entry changes. A row with
 * `progress` shows how far it was watched (a bar and "mm:ss left"), and `playing` marks the one mpv plays.
 *
 * A chapter row with `pages` shows how far it was read ("Page 13 of 92" and a bar). With `openable`
 * (ChapterList), a click on a row (not on its checkbox or buttons) emits `open` with its id: it opens the reader.
 *
 * A row with `downloaded` has a "Downloaded" badge, and the `tools` slot adds controls to the toolbar.
 *
 * An episode row with a `preview` shows that image at its start (hidden when it fails to load), and one with a
 * `summary` shows it below the name, two lines at most (the whole text in its tooltip).
 */
const props = defineProps<{
  kind: MediaKind;
  entryId: number;
  items: readonly ListItem[];
  /** "episode"/"episodes", "chapter"/"chapters". */
  noun: { one: string; many: string };
  /** "Watched"/"Unwatched", "Read"/"Unread". */
  doneLabels: { done: string; notDone: string };
  /** What the rows can't do yet. */
  note: string;
  /** Rows can be selected (a checkbox each) for the `bulk-actions` slot. */
  selectable?: boolean;
  /** A click on a row emits `open` (ChapterList: read it). */
  openable?: boolean;
}>();
const emit = defineEmits<{ open: [id: number] }>();

function onRowClick(event: MouseEvent, id: number) {
  if (!props.openable) return;
  const target = event.target as Element | null;
  if (target?.closest("button, input, a, select, label")) return;
  emit("open", id);
}
const selected = defineModel<number[]>("selected", { default: () => [] });

defineSlots<{
  /** More controls at the end of the toolbar (ChapterList: "Download…"). */
  tools(): unknown;
  notice(): unknown;
  actions(props: { item: ListItem }): unknown;
  "bulk-actions"(props: { ids: number[] }): unknown;
}>();

const store = useItemListStore();

const SORT_LABELS: Record<ItemSortKey, string> = {
  source: "Source order",
  number: "Number",
  date: "Upload date",
};

const sort = computed(() => store.sortOf(props.kind));
const filters = computed(() => store.filtersOf(props.kind, props.entryId));

const sortBy = computed({
  get: () => sort.value.by,
  set: (by: ItemSortKey) => store.setSort(props.kind, { ...sort.value, by }),
});
function toggleDirection() {
  store.setSort(props.kind, { ...sort.value, desc: !sort.value.desc });
}

const progress = computed({
  get: () => filters.value.progress,
  set: (p: ProgressFilter) =>
    store.setFilters(props.kind, props.entryId, { ...filters.value, progress: p }),
});
const bookmarked = computed({
  get: () => filters.value.bookmarked,
  set: (b: boolean) =>
    store.setFilters(props.kind, props.entryId, { ...filters.value, bookmarked: b }),
});
const scanlatorList = computed(() => scanlators(props.items));
const scanlator = computed({
  get: () =>
    filters.value.scanlator !== null && scanlatorList.value.includes(filters.value.scanlator)
      ? filters.value.scanlator
      : "",
  set: (s: string) =>
    store.setFilters(props.kind, props.entryId, { ...filters.value, scanlator: s || null }),
});
const effectiveFilters = computed(() => ({
  ...filters.value,
  scanlator: scanlator.value || null,
}));
const filterCount = computed(() => activeFilterCount(effectiveFilters.value));

function clearFilters() {
  store.setFilters(props.kind, props.entryId, {
    progress: "all",
    bookmarked: false,
    scanlator: null,
  });
}

const shown = computed(() =>
  sortItems(filterItems(props.items, effectiveFilters.value), sort.value),
);
const resetKey = computed(() =>
  JSON.stringify([props.entryId, sort.value, effectiveFilters.value]),
);

// ---------------------------------------------------------------------------------------------------------------
// Selection

const selectedSet = computed(() => new Set(selected.value));
/** The row a Shift+click extends from: the last one clicked. */
const anchor = ref<number | null>(null);

watch(
  () => props.entryId,
  () => {
    selected.value = [];
    anchor.value = null;
  },
);

function onSelect(event: MouseEvent, id: number) {
  const next = new Set(selectedSet.value);
  const on = !next.has(id);
  const ids = shown.value.map((i) => i.id);
  const from = anchor.value === null ? -1 : ids.indexOf(anchor.value);
  const to = ids.indexOf(id);
  if (event.shiftKey && from >= 0 && to >= 0) {
    for (const i of ids.slice(Math.min(from, to), Math.max(from, to) + 1)) {
      if (on) next.add(i);
      else next.delete(i);
    }
  } else if (on) next.add(id);
  else next.delete(id);
  anchor.value = id;
  selected.value = [...next];
}

function selectAllShown() {
  selected.value = [...new Set([...selected.value, ...shown.value.map((i) => i.id)])];
}

function clearSelection() {
  selected.value = [];
  anchor.value = null;
}

// ---------------------------------------------------------------------------------------------------------------
// Previews

const backend = useBackendStore();
/** Rows whose preview image failed to load, so they show none. */
const failedPreviews = reactive(new Set<number>());
watch(
  () => props.entryId,
  () => failedPreviews.clear(),
);

function previewSrc(item: ListItem): string | null {
  // reading the store makes the URL follow a backend restart (as useAssetUrl)
  void backend.ready;
  void backend.info;
  if (!item.preview || failedPreviews.has(item.id)) return null;
  return api.assetUrl(item.preview);
}

// ---------------------------------------------------------------------------------------------------------------
// Progress

const PLAYING_LABELS: Record<NonNullable<ListItem["playing"]>, string> = {
  playing: "Playing",
  paused: "Paused",
  retrying: "Retrying…",
};

/**
 * A row's progress to show: an episode with a position that isn't watched (unless it is playing again), or a chapter
 * read partway.
 */
function progressOf(item: ListItem) {
  const pages = chapterProgress(item);
  if (pages) {
    return {
      text: pages.text,
      percent: pages.share === null ? 0 : Math.round(pages.share * 1000) / 10,
      known: pages.share !== null,
    };
  }
  const p = item.progress;
  if (!p || p.positionMs <= 0 || (item.done && !item.playing)) return null;
  return {
    text: progressText(p),
    percent: Math.round(progressShare(p) * 1000) / 10,
    known: p.durationMs > 0,
  };
}

const countLine = computed(() => {
  const total = formatCount(props.items.length, props.noun.one, props.noun.many);
  return filterCount.value
    ? `${total} · ${shown.value.length.toLocaleString("en-US")} shown`
    : total;
});
</script>

<template>
  <section class="item-list" :aria-label="noun.many">
    <header class="toolbar">
      <h2 class="count" data-testid="item-count" :title="note">{{ countLine }}</h2>
      <p class="sr-only">{{ note }}</p>
      <label class="btn btn-icon toggle" title="Bookmarked only">
        <input v-model="bookmarked" type="checkbox" class="sr-only" data-testid="item-bookmarked" />
        <AppIcon name="bookmark" :size="18" :filled="bookmarked" />
        <span class="sr-only">Bookmarked only</span>
      </label>
      <select
        v-model="progress"
        class="field pill"
        aria-label="Show"
        title="Show"
        data-testid="item-progress"
      >
        <option value="all">All</option>
        <option value="notDone">{{ doneLabels.notDone }}</option>
        <option value="done">{{ doneLabels.done }}</option>
      </select>
      <select
        v-if="scanlatorList.length > 1"
        v-model="scanlator"
        class="field pill scanlator"
        aria-label="Scanlator"
        title="Scanlator"
        data-testid="item-scanlator"
      >
        <option value="">All scanlators</option>
        <option v-for="s in scanlatorList" :key="s" :value="s">{{ s }}</option>
      </select>
      <span class="sort">
        <select
          v-model="sortBy"
          class="field pill"
          aria-label="Sort"
          title="Sort"
          data-testid="item-sort"
        >
          <option v-for="(label, key) in SORT_LABELS" :key="key" :value="key">{{ label }}</option>
        </select>
        <button
          type="button"
          class="btn btn-icon"
          data-action="sort-direction"
          :title="sort.desc ? 'Descending' : 'Ascending'"
          :aria-label="
            sort.desc ? 'Descending, switch to ascending' : 'Ascending, switch to descending'
          "
          @click="toggleDirection"
        >
          <AppIcon :name="sort.desc ? 'down' : 'up'" :size="18" />
        </button>
      </span>
      <slot name="tools" />
      <button
        v-if="filterCount"
        type="button"
        class="btn btn-plain"
        data-action="clear-item-filters"
        @click="clearFilters"
      >
        Clear filters
      </button>
    </header>
    <slot name="notice" />
    <div
      v-if="selectable && selected.length"
      class="bulk"
      role="toolbar"
      aria-label="Selected"
      data-testid="bulk-bar"
    >
      <span data-testid="selected-count"
        >{{ selected.length.toLocaleString("en-US") }} selected</span
      >
      <slot name="bulk-actions" :ids="selected" />
      <button type="button" class="btn" data-action="select-all" @click="selectAllShown">
        Select all shown
      </button>
      <button type="button" class="btn" data-action="clear-selection" @click="clearSelection">
        Clear
      </button>
    </div>

    <p v-if="items.length === 0" class="muted" data-testid="items-none">No {{ noun.many }} yet.</p>
    <p v-else-if="shown.length === 0" class="muted" data-testid="items-filtered-out">
      No {{ noun.many }} match the filters.
    </p>
    <VirtualList
      v-else
      class="rows"
      :items="shown"
      :item-key="(i) => i.id"
      :estimate-size="66"
      :reset-key="resetKey"
      :label="noun.many"
      data-testid="item-rows"
    >
      <template #default="{ item }">
        <div
          class="row"
          :class="{ done: item.done, selected: selectedSet.has(item.id), openable }"
          data-testid="item-row"
          :data-id="item.id"
          @click="onRowClick($event, item.id)"
        >
          <input
            v-if="selectable"
            type="checkbox"
            class="select"
            :checked="selectedSet.has(item.id)"
            :aria-label="`Select ${item.name}`"
            data-testid="item-select"
            @click="onSelect($event, item.id)"
          />
          <img
            v-if="previewSrc(item)"
            class="preview"
            :src="previewSrc(item)!"
            alt=""
            loading="lazy"
            data-testid="item-preview"
            @error="failedPreviews.add(item.id)"
          />
          <div class="text">
            <span class="name">{{ item.name }}</span>
            <span
              v-if="item.summary"
              class="summary"
              :title="item.summary"
              data-testid="item-summary"
              >{{ item.summary }}</span
            >
            <span class="sub">
              <span v-if="item.playing" class="playing" data-testid="item-playing">{{
                PLAYING_LABELS[item.playing]
              }}</span>
              <span v-if="progressOf(item)" class="left" data-testid="item-progress-text">{{
                progressOf(item)!.text
              }}</span>
              <span v-if="item.date">{{ formatDate(item.date) }}</span>
              <span v-if="item.scanlator">{{ item.scanlator }}</span>
            </span>
            <span
              v-if="progressOf(item)?.known"
              class="bar"
              role="progressbar"
              aria-label="Progress"
              aria-valuemin="0"
              aria-valuemax="100"
              :aria-valuenow="progressOf(item)!.percent"
              data-testid="item-progress-bar"
            >
              <span class="bar-fill" :style="{ width: `${progressOf(item)!.percent}%` }" />
            </span>
          </div>
          <span class="badges">
            <span v-if="item.filler" class="badge warn">Filler</span>
            <span v-if="item.bookmarked" class="mark" title="Bookmarked" data-testid="bookmarked"
              ><AppIcon name="bookmark" :size="18" filled /><span class="sr-only"
                >Bookmarked</span
              ></span
            >
            <span v-if="item.done" class="fact">{{ doneLabels.done }}</span>
            <span v-if="item.downloaded" class="fact ok" title="Downloaded" data-testid="downloaded"
              ><AppIcon name="check" :size="16" /><span class="wide-only">Downloaded</span></span
            >
            <slot name="actions" :item="item" />
          </span>
        </div>
      </template>
    </VirtualList>
  </section>
</template>

<style scoped>
.item-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  min-height: 0;
}

.toolbar {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  padding: 0 var(--space-1);
}

.count {
  flex: 1 1 auto;
  margin: 0;
  padding: 0 var(--space-1);
  font-family: var(--font-family-display);
  font-size: var(--font-size-subtitle);
  font-weight: var(--font-weight-bold);
}

.toolbar .btn-icon {
  width: 38px;
}

.toolbar .btn,
.toolbar :slotted(.field),
.toolbar .field {
  min-height: 38px;
}

.scanlator {
  max-width: 180px;
}

.sort {
  display: inline-flex;
  gap: var(--space-1);
}

/* An icon that stays pressed: a checkbox behind it */
.toggle {
  position: relative;
}

.toggle:has(:checked) {
  background: var(--color-accent-soft);
  color: var(--color-accent-text);
}

.toggle:has(:focus-visible) {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.muted {
  margin: 0;
  padding: 0 var(--space-2);
  color: var(--color-text-tertiary);
}

.rows {
  flex: 1;
  min-height: 0;
  padding-bottom: 6px;
}

.row {
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 60px;
  padding: 9px 12px 9px 16px;
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  background: var(--color-panel-row);
}

.row.selected {
  border-color: var(--color-accent);
}

.row.openable {
  cursor: pointer;
}

.row.openable:hover {
  background-image: linear-gradient(var(--color-surface-hover), var(--color-surface-hover));
}

.bulk {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 8px 10px 8px var(--space-4);
  border-radius: 24px;
  background: var(--color-fill);
}

.bulk .btn,
.bulk :slotted(.btn) {
  min-height: 34px;
  padding: 0 14px;
  font-size: 13px;
}

.playing {
  color: var(--color-accent-text);
  font-weight: var(--font-weight-semibold);
}

.left {
  color: var(--color-accent-text);
  font-weight: var(--font-weight-semibold);
}

.bar {
  display: block;
  width: 100%;
  max-width: 180px;
  height: 4px;
  margin-top: 3px;
  overflow: hidden;
  border-radius: var(--radius-pill);
  background: var(--color-border-strong);
}

.bar-fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--color-accent);
}

.preview {
  flex: none;
  width: 104px;
  aspect-ratio: 16 / 9;
  border-radius: var(--radius-sm);
  background: var(--color-surface-sunken);
  object-fit: cover;
}

.summary {
  display: -webkit-box;
  overflow: hidden;
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
}

.row.done .name {
  color: var(--color-text-tertiary);
}

.text {
  display: grid;
  flex: 1;
  gap: 2px;
  min-width: 0;
}

.name {
  overflow: hidden;
  font-weight: var(--font-weight-semibold);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sub {
  display: flex;
  flex-wrap: wrap;
  gap: 0 var(--space-3);
  color: var(--color-text-tertiary);
  font-size: var(--font-size-caption);
}

.badges {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--space-2);
}

.mark {
  display: inline-flex;
  color: var(--color-accent-text);
}

.fact {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--color-text-tertiary);
  font-size: var(--font-size-caption);
  white-space: nowrap;
}

.fact.ok {
  padding: 0 6px;
  color: var(--color-success);
}

/* A narrow panel (a small window): the check alone says "Downloaded" */
@container (max-width: 600px) {
  .wide-only {
    display: none;
  }
}
</style>
