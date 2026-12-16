<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import { SwitchRoot, SwitchThumb } from "reka-ui";
import { api } from "../api/client";
import type { EntrySummary, MediaKind, Source } from "../api/types";
import { useGlobalSearch } from "../composables/useGlobalSearch";
import { useSources } from "../composables/useSources";
import { useGlobalSearchStore } from "../stores/globalSearch";
import { usePinnedSourcesStore } from "../stores/pinnedSources";
import { formatLang } from "../utils/format";
import { LimiterSkipped } from "../utils/limit";
import { canBrowse, orderedSources, sourceAccess } from "../utils/sources";
import ErrorNotice from "./ErrorNotice.vue";
import MediaCard from "./MediaCard.vue";

/*
 * Finding the new entry of a migration: global search (useGlobalSearch, the same cache and turns) for `query` on
 * every usable source of the kind but the old one (`excludeSourceId`), in Browse's order. The box starts with the old
 * title and can be edited (Enter searches again). A card is a button: clicking it emits `pick` with the entry and its
 * source. "Pinned only" and "Hide sources with no results" are global search's own switches.
 */
const props = defineProps<{
  kind: MediaKind;
  query: string;
  excludeSourceId: string;
  /** The card picked so far, marked. */
  selectedId?: number | null;
}>();
const emit = defineEmits<{ pick: [entry: EntrySummary, source: Source] }>();

const typed = ref(props.query);
const searched = ref(props.query.trim());
watch(
  () => props.query,
  (q) => {
    typed.value = q;
    searched.value = q.trim();
  },
);
function submit() {
  const q = typed.value.trim();
  if (q) searched.value = q;
}

const pinned = usePinnedSourcesStore();
const options = useGlobalSearchStore();
const sources = useSources(() => props.kind);

const pinnedOnly = computed({
  get: () => options.options[props.kind].pinnedOnly,
  set: (v: boolean) => options.set(props.kind, { pinnedOnly: v }),
});
const hideEmpty = computed({
  get: () => options.options[props.kind].hideEmpty,
  set: (v: boolean) => options.set(props.kind, { hideEmpty: v }),
});

const pinnedIds = computed(() => pinned.pins[props.kind]);
const searchable = computed(() =>
  orderedSources(sources.data.value ?? [], pinnedIds.value).filter(
    (s) =>
      s.id !== props.excludeSourceId &&
      canBrowse(sourceAccess(s)) &&
      (!pinnedOnly.value || pinnedIds.value.includes(s.id)),
  ),
);

const results = useGlobalSearch(
  () => props.kind,
  searched,
  computed(() => searchable.value.map((s) => s.id)),
);

type RowState = "loading" | "error" | "empty" | "results";
function rowState(id: string): RowState {
  const r = results.value.get(id);
  if (!r || r.isPending || r.error instanceof LimiterSkipped) return "loading";
  if (r.isError) return r.isFetching ? "loading" : "error";
  return r.data?.items.length ? "results" : "empty";
}
const rows = computed(() =>
  searchable.value
    .map((s) => ({ source: s, state: rowState(s.id) }))
    .filter((r) => !(hideEmpty.value && r.state === "empty")),
);
</script>

<template>
  <div class="migration-search">
    <form class="box" role="search" @submit.prevent="submit">
      <input
        v-model="typed"
        class="field"
        type="search"
        spellcheck="false"
        :placeholder="`Search your other ${kind} sources`"
        :aria-label="`Search your other ${kind} sources`"
        data-testid="migrate-search-input"
      />
      <button type="submit" class="btn" :disabled="!typed.trim()">Search</button>
    </form>

    <div class="options">
      <label class="switch-label">
        <SwitchRoot v-model="pinnedOnly" class="switch" data-testid="migrate-pinned-only">
          <SwitchThumb class="switch-thumb" />
        </SwitchRoot>
        Pinned only
      </label>
      <label class="switch-label">
        <SwitchRoot v-model="hideEmpty" class="switch" data-testid="migrate-hide-empty">
          <SwitchThumb class="switch-thumb" />
        </SwitchRoot>
        Hide sources with no results
      </label>
    </div>

    <ErrorNotice
      v-if="sources.isError.value"
      :error="sources.error.value"
      @retry="sources.refetch()"
    />
    <p v-else-if="sources.isPending.value" class="muted">Loading sources&hellip;</p>
    <p v-else-if="searchable.length === 0" class="muted" data-testid="migrate-no-sources">
      No other {{ kind }} source can be searched{{ pinnedOnly ? " among the pinned ones" : "" }}.
      Install one in <RouterLink to="/extensions">Extensions</RouterLink>.
    </p>
    <template v-else>
      <section
        v-for="r in rows"
        :key="r.source.id"
        class="row"
        data-testid="migrate-search-row"
        :data-id="r.source.id"
        :data-state="r.state"
      >
        <header class="row-head">
          <img
            v-if="api.assetUrl(r.source.iconUrl)"
            class="icon"
            :src="api.assetUrl(r.source.iconUrl) ?? undefined"
            alt=""
            width="24"
            height="24"
            loading="lazy"
          />
          <span v-else class="icon icon-fallback" aria-hidden="true">
            {{ r.source.name.charAt(0) }}
          </span>
          <span class="row-title">{{ r.source.name }}</span>
          <span class="row-lang">{{ formatLang(r.source.lang) }}</span>
        </header>
        <p v-if="r.state === 'loading'" class="muted">Searching&hellip;</p>
        <ErrorNotice
          v-else-if="r.state === 'error'"
          :title="`Couldn't search ${r.source.name}`"
          :error="results.get(r.source.id)?.error"
          @retry="results.get(r.source.id)?.refetch()"
        />
        <p v-else-if="r.state === 'empty'" class="muted">Nothing found</p>
        <ul v-else class="strip" :aria-label="`Results on ${r.source.name}`">
          <li v-for="item in results.get(r.source.id)?.data?.items ?? []" :key="item.id">
            <MediaCard
              :entry="item"
              selectable
              :selected="item.id === selectedId"
              @select="emit('pick', item, r.source)"
            />
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<style scoped>
.migration-search {
  display: grid;
  gap: var(--space-3);
  min-width: 0;
}

.box {
  display: flex;
  gap: var(--space-2);
  max-width: 560px;
}

.box .field {
  flex: 1;
  min-width: 0;
}

.options {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-4);
}

.switch-label {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  cursor: pointer;
}

.switch {
  position: relative;
  width: 40px;
  height: 20px;
  padding: 0;
  border: 1px solid var(--color-text-secondary);
  border-radius: 10px;
  background: transparent;
  cursor: pointer;
}

.switch[data-state="checked"] {
  border-color: var(--color-accent);
  background: var(--color-accent);
}

.switch-thumb {
  display: block;
  width: 12px;
  height: 12px;
  margin-left: 3px;
  border-radius: 50%;
  background: var(--color-text-secondary);
  transition: transform var(--duration-fast) var(--easing-standard);
}

.switch[data-state="checked"] .switch-thumb {
  background: var(--color-on-accent);
  transform: translateX(20px);
}

.row {
  display: grid;
  gap: var(--space-2);
  min-width: 0;
}

.row-head {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
}

.icon {
  flex: none;
  width: 24px;
  height: 24px;
  border-radius: var(--radius-sm);
}

.icon-fallback {
  display: grid;
  place-items: center;
  background: var(--color-surface-sunken);
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);
}

.row-title {
  font-weight: var(--font-weight-semibold);
}

.row-lang {
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);
}

.strip {
  display: grid;
  grid-auto-columns: 140px;
  grid-auto-flow: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0 0 var(--space-2);
  overflow-x: auto;
  list-style: none;
}

.muted {
  margin: 0;
  color: var(--color-text-tertiary);
}
</style>
