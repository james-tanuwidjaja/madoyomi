<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import type { LibraryEntry } from "../api/types";
import {
  useCategories,
  useRemoveFromLibrary,
  useSetCategorySort,
} from "../composables/useCategories";
import { useLibrary } from "../composables/useEntries";
import { useUpdateMarks } from "../composables/useLibraryUpdates";
import { useLocalVideosSync } from "../composables/useLocalVideos";
import { useBackendStore } from "../stores/backend";
import { useLibraryCategoryStore } from "../stores/libraryCategory";
import {
  activeLibraryFilters,
  filterLibrary,
  useLibraryFiltersStore,
  type LibraryFilters,
} from "../stores/libraryFilters";
import {
  naturalDesc,
  sortLibrary,
  useLibrarySortStore,
  type LibrarySortKey,
} from "../stores/librarySort";
import { useMediaKindStore } from "../stores/mediaKind";
import { categorySort, entriesIn, libraryTabs, pickTab } from "../utils/categories";
import { formatCount } from "../utils/format";
import { releaseLabel } from "../utils/releaseDate";
import CategoriesDialog from "../components/CategoriesDialog.vue";
import CategoryPicker from "../components/CategoryPicker.vue";
import AppIcon from "../components/AppIcon.vue";
import LibraryUpdateButton from "../components/LibraryUpdateButton.vue";
import ErrorNotice from "../components/ErrorNotice.vue";
import MediaCard from "../components/MediaCard.vue";
import PageLayout from "../components/PageLayout.vue";
import PopMenu from "../components/PopMenu.vue";
import VirtualGrid from "../components/VirtualGrid.vue";

/*
 * The Library: the current kind's saved entries as a grid of covers (virtualized above 60). An
 * empty library links to Browse. The search box and "Update library" are in the shell's top bar; the filters, the sort
 * and the rest of the actions (Select, Categories, updating one category) are beside the tabs.
 *
 * Categories (one list per kind):
 * - a tab per category, with its count, once the kind has a category besides Default (Default's tab only while it
 *   holds entries); the open tab is remembered per kind on this device;
 * - each tab has its own sort (title, date added, date fetched, unwatched/unread, last watched/read), either way,
 *   kept in the category's meta. A category without one uses the kind's last chosen sort (on this device), which is
 *   all there is without tabs;
 * - "Categories" opens the management dialog; "Select" picks entries (a click, Shift+click for a range, Select all)
 *   for "Set categories" and "Remove from library"; Esc or Done ends it.
 *
 * Each card shows its unwatched/unread count (from the library query, fetched again when progress
 * changes), and the sort has "Unwatched/Unread" and "Last watched/read". "Date fetched" puts the newest release
 * first: the release date the source gave for the newest chapter or episode, or when it was first fetched when the
 * source gives none (utils/releaseDate.ts); the card's tooltip shows that date.
 *
 * "Update library" checks the kind's library for new items ("Update <tab>" only the open category),
 * and a card an update check found new items in shows "N new" until the entry is opened.
 *
 * The videos in the user's folders (Settings, Local videos) are brought in on each visit (composables/useLocalVideos.ts).
 *
 * Search and filters (since 0.4.0): the search box finds titles in the open tab by every word typed (case and
 * accents ignored; cleared when the kind changes or the page is left), and "Unread/Unwatched", "Downloaded" and
 * "Started" show only those titles (stores/libraryFilters.ts; kept per kind on this device). The tabs' counts stay
 * the whole category's.
 */
const backend = useBackendStore();
const mediaKind = useMediaKindStore();
const sorts = useLibrarySortStore();
const tabStore = useLibraryCategoryStore();
const filterStore = useLibraryFiltersStore();

const kind = computed(() => mediaKind.kind);
const library = useLibrary(kind);
const localVideos = useLocalVideosSync(kind);
const categories = useCategories(kind);
const setCategorySort = useSetCategorySort();
const removeFromLibrary = useRemoveFromLibrary();
const marks = useUpdateMarks(kind);

const all = computed(() => library.data.value ?? []);
const tabs = computed(() => libraryTabs(categories.data.value ?? [], all.value));
const current = computed(() => pickTab(tabs.value, tabStore.selected[kind.value]));

function openTab(id: number) {
  tabStore.set(kind.value, id);
}

function onTabKey(event: KeyboardEvent) {
  const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
  if (!step || !current.value) return;
  event.preventDefault();
  const i = tabs.value.findIndex((t) => t.category.id === current.value!.category.id);
  const next = tabs.value[(i + step + tabs.value.length) % tabs.value.length];
  if (!next) return;
  openTab(next.category.id);
  (event.currentTarget as HTMLElement)
    .querySelector<HTMLElement>(`[data-id="${next.category.id}"]`)
    ?.focus();
}

const sort = computed(
  () => (current.value && categorySort(current.value.category)) ?? sorts.sorts[kind.value],
);
function setSort(by: LibrarySortKey, desc: boolean) {
  const next = { by, desc };
  sorts.set(kind.value, next);
  const tab = current.value;
  if (tab) setCategorySort.mutate({ kind: kind.value, categoryId: tab.category.id, sort: next });
}
const sortBy = computed({
  get: () => sort.value.by,
  // a new key starts in its natural direction: titles A to Z, the others the most or the newest first
  set: (by: LibrarySortKey) => setSort(by, naturalDesc(by)),
});
function toggleDirection() {
  setSort(sort.value.by, !sort.value.desc);
}

const search = ref("");
watch(kind, () => (search.value = ""));
const filters = computed(() => filterStore.filters[kind.value]);
function setFilter(key: keyof LibraryFilters, on: boolean) {
  filterStore.set(kind.value, { ...filters.value, [key]: on });
}
const filtering = computed(
  () => activeLibraryFilters(filters.value) > 0 || search.value.trim() !== "",
);
function clearFilters() {
  search.value = "";
  filterStore.clear(kind.value);
}

const inTab = computed(() =>
  current.value ? entriesIn(all.value, current.value.category) : all.value,
);
const shown = computed(() => filterLibrary(inTab.value, filters.value, search.value));
const entries = computed(() => sortLibrary(shown.value, sort.value));
const subtitle = computed(() =>
  library.data.value
    ? formatCount(all.value.length, `saved ${kind.value}`, `saved ${kind.value}`)
    : undefined,
);
const resetKey = computed(() =>
  JSON.stringify([
    kind.value,
    current.value?.category.id ?? null,
    sort.value,
    filters.value,
    search.value.trim(),
  ]),
);
const directionLabel = computed(() => {
  const desc = sort.value.desc;
  if (sort.value.by === "title") return desc ? "Z to A" : "A to Z";
  if (sort.value.by === "unread") return desc ? "Most first" : "Fewest first";
  return desc ? "Newest first" : "Oldest first";
});
const verbs = computed(() =>
  kind.value === "anime"
    ? { unread: "Unwatched", last: "Last watched" }
    : { unread: "Unread", last: "Last read" },
);
const filterLabels = computed(() => ({
  unread: verbs.value.unread,
  downloaded: "Downloaded",
  started: "Started",
}));

// ---------------------------------------------------------------------------------------------------------------
// Selection

const selecting = ref(false);
const selected = ref<number[]>([]);
const selectedSet = computed(() => new Set(selected.value));
/** The card a Shift+click extends from: the last one clicked. */
const anchor = ref<number | null>(null);
const confirmingRemove = ref(false);

function startSelecting() {
  selecting.value = true;
}

function stopSelecting() {
  selecting.value = false;
  selected.value = [];
  anchor.value = null;
  confirmingRemove.value = false;
}

watch(kind, stopSelecting);
// entries that left the library (or the kind) leave the selection
watch(all, (list) => {
  const ids = new Set(list.map((e) => e.id));
  if (selected.value.some((id) => !ids.has(id)))
    selected.value = selected.value.filter((id) => ids.has(id));
});

function onCardClick(event: MouseEvent, id: number) {
  if (!selecting.value) return;
  event.preventDefault();
  const next = new Set(selectedSet.value);
  const on = !next.has(id);
  const ids = entries.value.map((e) => e.id);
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
  confirmingRemove.value = false;
}

function selectAll() {
  selected.value = [...new Set([...selected.value, ...entries.value.map((e) => e.id)])];
}

const selectedEntries = computed<LibraryEntry[]>(() =>
  all.value.filter((e) => selectedSet.value.has(e.id)),
);

const updater = ref<InstanceType<typeof LibraryUpdateButton> | null>(null);
const pickerOpen = ref(false);
const manageOpen = ref(false);

async function removeSelected() {
  if (!confirmingRemove.value) {
    confirmingRemove.value = true;
    return;
  }
  try {
    await removeFromLibrary.mutateAsync({ kind: kind.value, ids: [...selected.value] });
    stopSelecting();
  } catch {
    // shown in the bar
  }
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === "Escape" && selecting.value && !pickerOpen.value && !manageOpen.value) {
    event.preventDefault();
    stopSelecting();
  }
}
</script>

<template>
  <PageLayout title="Library" :subtitle="subtitle" fill hide-title>
    <template v-if="all.length > 0 && !selecting" #search>
      <input
        v-model="search"
        type="search"
        class="field pill search"
        :placeholder="`Search your ${kind}`"
        :aria-label="`Search your ${kind} library`"
        data-testid="library-search"
        @keydown.esc.stop="search = ''"
      />
    </template>
    <template v-if="all.length > 0" #top>
      <LibraryUpdateButton ref="updater" :kind="kind" />
    </template>

    <ErrorNotice
      v-if="library.isError.value"
      :title="`Couldn't load your ${kind} library`"
      :error="library.error.value"
      @retry="library.refetch()"
    />
    <p v-else-if="library.isPending.value" class="muted">
      {{ backend.ready ? "Loading\u2026" : "Waiting for the backend\u2026" }}
    </p>
    <p v-else-if="all.length === 0 && localVideos.isLoading.value" class="muted">Loading&hellip;</p>
    <div v-else-if="all.length === 0" class="empty" data-testid="library-empty">
      <h2>Your {{ kind }} library is empty.</h2>
      <p class="muted">Find something in Browse, open it and choose "Add to library".</p>
      <RouterLink to="/browse" class="btn btn-accent" data-action="browse"
        >Browse {{ kind }} sources</RouterLink
      >
    </div>
    <div v-else class="body" @keydown="onKeydown">
      <div class="head">
        <div
          v-if="tabs.length"
          class="tab-list tabs"
          role="tablist"
          :aria-label="`${kind} categories`"
          data-testid="category-tabs"
          @keydown="onTabKey"
        >
          <button
            v-for="t in tabs"
            :key="t.category.id"
            type="button"
            role="tab"
            class="tab"
            :aria-selected="t.category.id === current?.category.id"
            :tabindex="t.category.id === current?.category.id ? 0 : -1"
            :data-id="t.category.id"
            data-testid="category-tab"
            @click="openTab(t.category.id)"
          >
            <span class="tab-name">{{ t.category.name }}</span>
            <span class="tab-count">{{ t.count.toLocaleString("en-US") }}</span>
          </button>
        </div>
        <p v-else class="tab tabs" aria-hidden="true" data-state="active">
          Library <span class="tab-count">{{ all.length.toLocaleString("en-US") }}</span>
        </p>

        <div v-if="!selecting" class="tools">
          <PopMenu
            icon="filter"
            label="Filter"
            :marked="activeLibraryFilters(filters) > 0"
            data-action="library-filters"
          >
            <div data-testid="library-filters">
              <label v-for="(label, key) in filterLabels" :key="key" class="menu-item">
                <input
                  type="checkbox"
                  :checked="filters[key]"
                  :data-testid="`library-filter-${key}`"
                  @change="setFilter(key, ($event.target as HTMLInputElement).checked)"
                />
                {{ label }}
              </label>
            </div>
          </PopMenu>
          <select
            v-model="sortBy"
            class="field pill"
            aria-label="Sort"
            title="Sort"
            data-testid="library-sort"
          >
            <option value="added">Date added</option>
            <option value="released">Date fetched</option>
            <option value="title">Title</option>
            <option value="unread">{{ verbs.unread }}</option>
            <option value="lastRead">{{ verbs.last }}</option>
          </select>
          <button
            type="button"
            class="btn btn-plain btn-icon"
            data-action="library-direction"
            :title="directionLabel"
            @click="toggleDirection"
          >
            <AppIcon :name="sort.desc ? 'down' : 'up'" />
            <span class="sr-only">{{ directionLabel }}</span>
          </button>
          <PopMenu icon="more" label="More" data-action="library-more">
            <button type="button" class="menu-item" data-action="select" @click="startSelecting">
              <AppIcon name="select" :size="18" />
              Select
            </button>
            <button
              type="button"
              class="menu-item"
              data-action="manage-categories"
              @click="manageOpen = true"
            >
              <AppIcon name="folder" :size="18" />
              Categories
            </button>
            <button
              v-if="current"
              type="button"
              class="menu-item"
              data-action="update-category"
              :title="`Check only ${current.category.name}, whatever its update setting`"
              @click="updater?.run(current.category.id)"
            >
              <AppIcon name="refresh" :size="18" />
              Update {{ current.category.name }}
            </button>
          </PopMenu>
        </div>
      </div>
      <p v-if="filtering && !selecting && entries.length > 0" class="shown">
        <span data-testid="library-shown"
          >{{ formatCount(entries.length, "title", "titles") }} shown</span
        >
        <button
          type="button"
          class="btn btn-small"
          data-action="clear-library-filters"
          @click="clearFilters"
        >
          Clear
        </button>
      </p>
      <div
        v-if="selecting"
        class="bulk"
        role="toolbar"
        aria-label="Selected"
        data-testid="library-bulk"
      >
        <span data-testid="selected-count">{{
          selected.length
            ? `${selected.length.toLocaleString("en-US")} selected`
            : "Click entries to select them"
        }}</span>
        <button
          type="button"
          class="btn"
          data-action="set-categories"
          :disabled="!selected.length"
          @click="pickerOpen = true"
        >
          Set categories
        </button>
        <button
          type="button"
          class="btn"
          :class="{ danger: confirmingRemove }"
          data-action="remove-selected"
          :disabled="!selected.length || removeFromLibrary.isPending.value"
          @click="removeSelected"
        >
          {{
            confirmingRemove
              ? `Remove ${formatCount(selected.length, "entry", "entries")}?`
              : "Remove from library"
          }}
        </button>
        <button type="button" class="btn" data-action="select-all" @click="selectAll">
          Select all
        </button>
        <span class="spacer" />
        <button
          type="button"
          class="btn btn-accent"
          data-action="done-selecting"
          @click="stopSelecting"
        >
          Done
        </button>
        <ErrorNotice
          v-if="removeFromLibrary.error.value"
          class="bulk-error"
          title="Couldn't remove them"
          :error="removeFromLibrary.error.value"
        />
      </div>

      <p
        v-if="entries.length === 0 && inTab.length > 0"
        class="muted"
        data-testid="library-no-match"
      >
        No titles match the search or filters.
        <button type="button" class="btn" data-action="clear-library-filters" @click="clearFilters">
          Clear
        </button>
      </p>
      <p v-else-if="entries.length === 0" class="muted" data-testid="category-empty">
        Nothing in {{ current?.category.name }} yet. Use Select, then Set categories, to add
        entries.
      </p>
      <VirtualGrid
        v-else
        class="grid"
        :gap="22"
        :items="entries"
        :item-key="(e) => e.id"
        :reset-key="resetKey"
        :label="`Your ${kind} library`"
        data-testid="library-grid"
      >
        <template #default="{ item }">
          <MediaCard
            :entry="item"
            hide-library-badge
            :count="item.unreadCount"
            :downloaded="item.downloadCount"
            :new-count="marks.data.value?.[item.id] ?? 0"
            :detail="releaseLabel(item)"
            :selectable="selecting"
            :selected="selectedSet.has(item.id)"
            @select="onCardClick($event, item.id)"
          />
        </template>
      </VirtualGrid>

      <CategoriesDialog v-model:open="manageOpen" :kind="kind" :entries="all" />
      <CategoryPicker
        v-model:open="pickerOpen"
        :kind="kind"
        :entries="selectedEntries"
        @saved="stopSelecting"
      />
    </div>
  </PageLayout>
</template>

<style scoped>
.body {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  min-height: 0;
}

.head {
  display: flex;
  flex: none;
  gap: var(--space-4);
  align-items: flex-start;
}

/* One line of categories, scrolled when there are more than fit */
.tabs {
  flex: 1;
  flex-wrap: nowrap;
  min-width: 0;
  margin: 0;
  overflow-x: auto;
  cursor: default;
  scrollbar-width: none;
}

.tab {
  cursor: pointer;
}

p.tab {
  cursor: default;
}

.tools {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--space-1);
}

.search {
  width: 100%;
  max-width: 440px;
}

.shown {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--space-3);
  margin: -8px 0 0;
  color: var(--color-text-secondary);
}

.bulk {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  padding: 10px 10px 10px 20px;
  border-radius: 28px;
  background: var(--color-fill);
}

.bulk-error {
  flex-basis: 100%;
}

.spacer {
  flex: 1;
}

.grid {
  flex: 1;
  min-height: 0;
}

.empty {
  display: grid;
  justify-items: start;
  align-content: start;
  gap: var(--space-2);
}

.empty h2 {
  margin: 0;
  font-size: var(--font-size-body-large);
}

.empty p,
.muted {
  margin: 0;
}

.muted {
  color: var(--color-text-tertiary);
}
</style>
