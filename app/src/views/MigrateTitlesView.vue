<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from "vue";
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from "reka-ui";
import { browseSource } from "../api/operations";
import type { EntrySummary, LibraryEntry, Source } from "../api/types";
import { useLibrary } from "../composables/useEntries";
import { useMigrateEntry } from "../composables/useMigration";
import { useSources } from "../composables/useSources";
import { useBackendStore } from "../stores/backend";
import { useMediaKindStore } from "../stores/mediaKind";
import { useMigrationOptionsStore } from "../stores/migrationOptions";
import { usePinnedSourcesStore } from "../stores/pinnedSources";
import { formatCount } from "../utils/format";
import { createLimiter } from "../utils/limit";
import { findMatch, sourceLabel, type FoundMatch } from "../utils/migration";
import { canBrowse, orderedSources, sourceAccess } from "../utils/sources";
import ErrorNotice from "../components/ErrorNotice.vue";
import MigrateDialog from "../components/MigrateDialog.vue";
import MigrationSearch from "../components/MigrationSearch.vue";
import PageLayout from "../components/PageLayout.vue";

/*
 * Migrating several titles of one source (`/browse/migrate/:sourceId`, from Browse's Migrate tab), in two steps:
 *
 * 1. Pick: the source's library titles (all ticked) and the sources to search (the pinned ones when there are any,
 *    else all; in Browse's order).
 * 2. Review: each title is searched on those sources in order, two titles at a time, and gets the first close match
 *    (utils/migration findMatch), or the first result marked "Check this match", or nothing. A row's match can be
 *    changed (the single-title search in a dialog) or the row skipped. "Migrate all" opens the migrate dialog, then
 *    migrates the rows with a match one after the other; a row that fails says why and can go again.
 *
 * Nothing is kept when the page is left.
 */
const props = defineProps<{ sourceId: string }>();
const backend = useBackendStore();
const mediaKind = useMediaKindStore();
const kind = computed(() => mediaKind.kind);
const pinned = usePinnedSourcesStore();
const migrationOptions = useMigrationOptionsStore();

const library = useLibrary(kind);
const sources = useSources(kind);
const oldSource = computed(() => sources.data.value?.find((s) => s.id === props.sourceId));
const oldName = computed(() => sourceLabel(props.sourceId, oldSource.value));
const titles = computed(() =>
  (library.data.value ?? [])
    .filter((e) => e.sourceId === props.sourceId)
    .sort((a, b) => a.title.localeCompare(b.title)),
);
const targets = computed(() =>
  orderedSources(sources.data.value ?? [], pinned.pins[kind.value]).filter(
    (s) => s.id !== props.sourceId && canBrowse(sourceAccess(s)),
  ),
);

// step 1: what to migrate, and where to look
const step = ref<"pick" | "review">("pick");
const pickedTitles = ref(new Set<number>());
const pickedTargets = ref(new Set<string>());
let titlesSeeded = false;
let targetsSeeded = false;
watch(
  titles,
  (list) => {
    if (titlesSeeded || !library.isSuccess.value) return;
    titlesSeeded = true;
    pickedTitles.value = new Set(list.map((e) => e.id));
  },
  { immediate: true },
);
watch(
  targets,
  (list) => {
    if (targetsSeeded || !sources.isSuccess.value) return;
    targetsSeeded = true;
    const pins = list.filter((s) => pinned.pins[kind.value].includes(s.id));
    pickedTargets.value = new Set((pins.length ? pins : list).map((s) => s.id));
  },
  { immediate: true },
);

function toggle<T>(set: Set<T>, value: T): Set<T> {
  const next = new Set(set);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}
const allTitlesPicked = computed(
  () => titles.value.length > 0 && titles.value.every((e) => pickedTitles.value.has(e.id)),
);
function toggleAllTitles() {
  pickedTitles.value = allTitlesPicked.value ? new Set() : new Set(titles.value.map((e) => e.id));
}

// step 2: the matches
type RowState = "waiting" | "searching" | "found" | "none";
type RunState = "idle" | "migrating" | "done" | "failed";
interface Row {
  entry: LibraryEntry;
  state: RowState;
  match: FoundMatch<Source> | null;
  skip: boolean;
  run: RunState;
  error: unknown;
}
const rows = ref<Row[]>([]);
let stopped = false;
onBeforeUnmount(() => (stopped = true));
const limiter = createLimiter(2);

function findMatches() {
  const order = targets.value.filter((s) => pickedTargets.value.has(s.id));
  rows.value = titles.value
    .filter((e) => pickedTitles.value.has(e.id))
    .map(
      (entry) =>
        reactive({
          entry,
          state: "waiting",
          match: null,
          skip: false,
          run: "idle",
          error: null,
        }) as Row,
    );
  step.value = "review";
  for (const row of rows.value) {
    void limiter
      .run(async () => {
        if (stopped) return;
        row.state = "searching";
        const found = await findMatch(
          row.entry.title,
          order,
          async (s) =>
            (
              await browseSource({
                kind: kind.value,
                sourceId: s.id,
                type: "SEARCH",
                page: 1,
                query: row.entry.title,
              })
            ).items,
          () => stopped,
        );
        // a match picked by hand while it searched stays
        if (!row.match) row.match = found;
        row.state = row.match ? "found" : "none";
      })
      .catch(() => {
        row.state = row.match ? "found" : "none";
      });
  }
}

const searching = computed(() =>
  rows.value.some((r) => r.state === "waiting" || r.state === "searching"),
);
const ready = computed(() => rows.value.filter((r) => r.match && !r.skip && r.run !== "done"));
const doneCount = computed(() => rows.value.filter((r) => r.run === "done").length);
const failedCount = computed(() => rows.value.filter((r) => r.run === "failed").length);

// changing one row's match
const changing = ref<Row | null>(null);
const changeOpen = computed({
  get: () => changing.value !== null,
  set: (v: boolean) => {
    if (!v) changing.value = null;
  },
});
function pickFor(entry: EntrySummary, source: Source) {
  const row = changing.value;
  if (!row) return;
  row.match = { entry, source, close: true };
  row.state = "found";
  row.skip = false;
  if (row.run === "failed") row.run = "idle";
  changing.value = null;
}

// migrating
const migrate = useMigrateEntry();
const dialogOpen = ref(false);
const running = ref(false);
async function migrateAll(keepOld: boolean) {
  if (running.value) return;
  running.value = true;
  const todo = [...ready.value];
  dialogOpen.value = false;
  for (const row of todo) {
    if (stopped) break;
    row.run = "migrating";
    row.error = null;
    try {
      await migrate.mutateAsync({
        kind: kind.value,
        fromId: row.entry.id,
        toId: row.match!.entry.id,
        options: { ...migrationOptions.options },
        keepOld,
      });
      row.run = "done";
    } catch (e) {
      row.run = "failed";
      row.error = e;
    }
  }
  running.value = false;
}

const pending = computed(() => library.isPending.value || sources.isPending.value);
const runLabel: Record<RunState, string> = {
  idle: "",
  migrating: "Migrating\u2026",
  done: "Done",
  failed: "Failed",
};
</script>

<template>
  <PageLayout title="Migrate" :subtitle="`From ${oldName}`" back="/browse/migrate">
    <ErrorNotice
      v-if="library.isError.value"
      :error="library.error.value"
      @retry="library.refetch()"
    />
    <ErrorNotice
      v-else-if="sources.isError.value"
      :error="sources.error.value"
      @retry="sources.refetch()"
    />
    <p v-else-if="pending" class="muted">
      {{ backend.ready ? "Loading\u2026" : "Waiting for the backend\u2026" }}
    </p>
    <p v-else-if="titles.length === 0" class="muted" data-testid="migrate-no-titles">
      No {{ kind }} from {{ oldName }} in your library.
    </p>

    <template v-else-if="step === 'pick'">
      <section class="panel" data-testid="migrate-pick-titles">
        <header class="panel-head">
          <h2>Titles</h2>
          <button
            type="button"
            class="btn btn-small"
            data-action="toggle-all"
            @click="toggleAllTitles"
          >
            {{ allTitlesPicked ? "Select none" : "Select all" }}
          </button>
        </header>
        <ul class="checks">
          <li v-for="e in titles" :key="e.id">
            <label class="check" :data-id="e.id">
              <input
                type="checkbox"
                :checked="pickedTitles.has(e.id)"
                @change="pickedTitles = toggle(pickedTitles, e.id)"
              />
              <span>{{ e.title }}</span>
            </label>
          </li>
        </ul>
      </section>

      <section class="panel" data-testid="migrate-pick-sources">
        <header class="panel-head">
          <h2>Search these sources</h2>
        </header>
        <p v-if="targets.length === 0" class="muted">
          No other {{ kind }} source can be searched. Install one in Extensions.
        </p>
        <template v-else>
          <p class="muted">In this order (pinned first). The first close match is taken.</p>
          <ul class="checks">
            <li v-for="s in targets" :key="s.id">
              <label class="check" :data-id="s.id">
                <input
                  type="checkbox"
                  :checked="pickedTargets.has(s.id)"
                  @change="pickedTargets = toggle(pickedTargets, s.id)"
                />
                <span>{{ s.name }}</span>
              </label>
            </li>
          </ul>
        </template>
      </section>

      <div class="actions">
        <button
          type="button"
          class="btn btn-accent"
          data-action="find-matches"
          :disabled="pickedTitles.size === 0 || pickedTargets.size === 0"
          @click="findMatches"
        >
          Find matches for {{ formatCount(pickedTitles.size, "title", "titles") }}
        </button>
      </div>
    </template>

    <template v-else>
      <div class="actions">
        <span class="muted" data-testid="migrate-summary">
          <template v-if="searching">Searching&hellip;</template>
          <template v-else-if="running">Migrating&hellip;</template>
          <template v-else>
            {{ formatCount(ready.length, "title", "titles") }} ready
            <template v-if="doneCount">&middot; {{ doneCount }} done</template>
            <template v-if="failedCount">&middot; {{ failedCount }} failed</template>
          </template>
        </span>
        <span class="spacer" />
        <button
          type="button"
          class="btn"
          :disabled="running"
          data-action="back-to-pick"
          @click="step = 'pick'"
        >
          Back
        </button>
        <button
          type="button"
          class="btn btn-accent"
          data-action="migrate-all"
          :disabled="running || ready.length === 0"
          @click="(migrate.reset(), (dialogOpen = true))"
        >
          Migrate&hellip;
        </button>
      </div>

      <ul class="review" data-testid="migrate-review">
        <li
          v-for="r in rows"
          :key="r.entry.id"
          class="review-row"
          :class="{ skipped: r.skip }"
          data-testid="migrate-review-row"
          :data-id="r.entry.id"
          :data-state="r.state"
          :data-run="r.run"
        >
          <span class="from">{{ r.entry.title }}</span>
          <span class="arrow" aria-hidden="true">&rarr;</span>
          <span class="to">
            <template v-if="r.state === 'waiting' || r.state === 'searching'">
              <span class="muted">Searching&hellip;</span>
            </template>
            <template v-else-if="r.match">
              {{ r.match.entry.title }}
              <span class="muted">&middot; {{ r.match.source.name }}</span>
              <span
                v-if="!r.match.close"
                class="badge warn"
                title="Its title isn't close: check it's the same"
              >
                Check this match
              </span>
            </template>
            <span v-else class="muted">No match found</span>
          </span>
          <span
            v-if="r.run !== 'idle'"
            class="badge"
            :class="{ ok: r.run === 'done', danger: r.run === 'failed' }"
          >
            {{ runLabel[r.run] }}
          </span>
          <span class="row-actions">
            <button
              type="button"
              class="btn btn-small"
              data-action="change-match"
              :disabled="running || r.run === 'done'"
              @click="changing = r"
            >
              {{ r.match ? "Change" : "Search" }}
            </button>
            <button
              type="button"
              class="btn btn-small"
              data-action="skip"
              :disabled="running || r.run === 'done'"
              :aria-pressed="r.skip"
              @click="r.skip = !r.skip"
            >
              {{ r.skip ? "Include" : "Skip" }}
            </button>
          </span>
          <ErrorNotice
            v-if="r.run === 'failed'"
            class="row-error"
            title="Couldn't migrate it"
            :error="r.error"
          />
        </li>
      </ul>

      <MigrateDialog
        v-model:open="dialogOpen"
        :kind="kind"
        :count="ready.length"
        :pending="running"
        @confirm="migrateAll"
      />

      <DialogRoot v-model:open="changeOpen">
        <DialogPortal>
          <DialogOverlay class="dialog-overlay" />
          <DialogContent class="dialog wide" data-testid="migrate-change-dialog">
            <DialogTitle class="dialog-title">Pick the match</DialogTitle>
            <DialogDescription class="dialog-description">
              For &ldquo;{{ changing?.entry.title }}&rdquo;.
            </DialogDescription>
            <MigrationSearch
              v-if="changing"
              :kind="kind"
              :query="changing.entry.title"
              :exclude-source-id="sourceId"
              :selected-id="changing.match?.entry.id ?? null"
              @pick="pickFor"
            />
            <div class="dialog-actions">
              <DialogClose class="btn">Cancel</DialogClose>
            </div>
          </DialogContent>
        </DialogPortal>
      </DialogRoot>
    </template>
  </PageLayout>
</template>

<style scoped>
.panel {
  display: grid;
  gap: var(--space-2);
}

.panel-head {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.panel-head h2 {
  margin: 0;
  font-size: var(--font-size-body);
  font-weight: var(--font-weight-semibold);
}

.checks {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: var(--space-1) var(--space-3);
  max-height: 40vh;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.check {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
  padding: var(--space-1) var(--space-2);
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.check:hover {
  background: var(--color-surface-hover);
}

.check span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.actions {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.spacer {
  flex: 1;
}

.review {
  display: grid;
  gap: var(--space-1);
  margin: 0;
  padding: 0;
  list-style: none;
}

.review-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1.4fr) auto auto;
  align-items: center;
  gap: var(--space-2) var(--space-3);
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-raised);
}

.review-row.skipped .from,
.review-row.skipped .to {
  opacity: 0.5;
  text-decoration: line-through;
}

.from,
.to {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.arrow {
  color: var(--color-text-tertiary);
}

.row-actions {
  display: flex;
  gap: var(--space-1);
  grid-column: 5;
}

.row-error {
  grid-column: 1 / -1;
}

.dialog.wide {
  width: min(960px, calc(100vw - 2 * var(--space-6)));
}

.muted {
  margin: 0;
  color: var(--color-text-tertiary);
}
</style>
