<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { SwitchRoot, SwitchThumb } from "reka-ui";
import { api } from "../api/client";
import type { Source } from "../api/types";
import { useGlobalSearch } from "../composables/useGlobalSearch";
import { useOpenInExtensions } from "../composables/useOpenInExtensions";
import { useSources } from "../composables/useSources";
import { useBackendStore } from "../stores/backend";
import { useGlobalSearchStore } from "../stores/globalSearch";
import { useMediaKindStore } from "../stores/mediaKind";
import { usePinnedSourcesStore } from "../stores/pinnedSources";
import { useSourceBrowseStore } from "../stores/sourceBrowse";
import { formatLang } from "../utils/format";
import { LimiterSkipped } from "../utils/limit";
import { ACCESS_BADGE, canBrowse, orderedSources, sourceAccess } from "../utils/sources";
import ErrorNotice from "../components/ErrorNotice.vue";
import GlobalSearchBox from "../components/GlobalSearchBox.vue";
import MediaCard from "../components/MediaCard.vue";
import PageLayout from "../components/PageLayout.vue";

/*
 * Global search (`/browse/search?q=...`): page 1 of the query on every usable source of the kind the sidebar's
 * switch is on (trusted and loaded, plus the built-in Local source), one row per source in Browse's order (pinned
 * first), each filled in when its source answers: its results as cards, "Nothing found", or its own error with
 * Retry. At most 5 sources are asked at once (useGlobalSearch). The switch searches the other kind's sources for
 * the same query. A row's name opens the source's page on its Search tab with the query.
 *
 * "Pinned only" asks only the pinned sources; "Hide sources with no results" hides the rows of sources that
 * answered with nothing. Both are kept per kind on this device. Sources that can't be searched (untrusted, not
 * loaded) are listed last, greyed out, with a way to Extensions.
 */
const route = useRoute();
const router = useRouter();
const backend = useBackendStore();
const mediaKind = useMediaKindStore();
const pinned = usePinnedSourcesStore();
const options = useGlobalSearchStore();
const sourcePages = useSourceBrowseStore();
const openInExtensions = useOpenInExtensions();

const kind = computed(() => mediaKind.kind);
const query = computed(() => {
  const q = route.query.q;
  return (typeof q === "string" ? q : "").trim();
});
const sources = useSources(kind);

const pinnedOnly = computed({
  get: () => options.options[kind.value].pinnedOnly,
  set: (v: boolean) => options.set(kind.value, { pinnedOnly: v }),
});
const hideEmpty = computed({
  get: () => options.options[kind.value].hideEmpty,
  set: (v: boolean) => options.set(kind.value, { hideEmpty: v }),
});

const pinnedIds = computed(() => pinned.pins[kind.value]);
const ordered = computed(() => orderedSources(sources.data.value ?? [], pinnedIds.value));
const inScope = computed(() =>
  pinnedOnly.value ? ordered.value.filter((s) => pinnedIds.value.includes(s.id)) : ordered.value,
);
const searchable = computed(() => inScope.value.filter((s) => canBrowse(sourceAccess(s))));
const notSearchable = computed(() => inScope.value.filter((s) => !canBrowse(sourceAccess(s))));
/** "Pinned only" with nothing pinned: a hint instead of an empty page. */
const noPins = computed(
  () => pinnedOnly.value && !ordered.value.some((s) => pinnedIds.value.includes(s.id)),
);

const results = useGlobalSearch(
  kind,
  query,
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
const allEmpty = computed(
  () => searchable.value.length > 0 && searchable.value.every((s) => rowState(s.id) === "empty"),
);

/** The source's page on its Search tab with this query. */
function openSource(s: Source) {
  const state = sourcePages.page(kind.value, s.id);
  state.query = query.value;
  state.tab = "SEARCH";
  void router.push(`/browse/${s.id}`);
}
</script>

<template>
  <PageLayout title="Search" :subtitle="query ? `All ${kind} sources` : undefined" back="/browse">
    <GlobalSearchBox :kind="kind" :query="query" />

    <div class="options">
      <label class="switch-label">
        <SwitchRoot v-model="pinnedOnly" class="switch" data-testid="search-pinned-only">
          <SwitchThumb class="switch-thumb" />
        </SwitchRoot>
        Pinned only
      </label>
      <label class="switch-label">
        <SwitchRoot v-model="hideEmpty" class="switch" data-testid="search-hide-empty">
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
    <p v-else-if="sources.isPending.value" class="muted">
      {{ backend.ready ? "Loading sources\u2026" : "Waiting for the backend\u2026" }}
    </p>
    <p v-else-if="noPins" class="muted" data-testid="search-no-pins">
      No pinned {{ kind }} sources yet. Pin sources in
      <RouterLink to="/browse">Browse</RouterLink> with their star, or turn off Pinned only.
    </p>
    <p v-else-if="ordered.length === 0" class="muted" data-testid="search-no-sources">
      No {{ kind }} sources yet. Install an extension in
      <RouterLink to="/extensions">Extensions</RouterLink>.
    </p>
    <p v-else-if="!query" class="muted" data-testid="search-prompt">
      Type a title and press Enter to search all your {{ kind }} sources.
    </p>
    <template v-else>
      <p v-if="searchable.length === 0" class="muted" data-testid="search-none-usable">
        None of these sources can be searched yet.
      </p>
      <p v-else-if="hideEmpty && allEmpty" class="muted" data-testid="search-all-empty">
        Nothing found in any source.
      </p>

      <section
        v-for="r in rows"
        :key="r.source.id"
        class="row"
        data-testid="search-row"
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
          <button
            type="button"
            class="row-name"
            data-action="open-source"
            :title="`Open ${r.source.name} with this search`"
            @click="openSource(r.source)"
          >
            {{ r.source.name }}
          </button>
          <span class="row-lang">{{ formatLang(r.source.lang) }}</span>
        </header>

        <p v-if="r.state === 'loading'" class="muted" data-testid="row-loading">
          Searching&hellip;
        </p>
        <ErrorNotice
          v-else-if="r.state === 'error'"
          :title="`Couldn't search ${r.source.name}`"
          :error="results.get(r.source.id)?.error"
          data-testid="row-error"
          @retry="results.get(r.source.id)?.refetch()"
        />
        <p v-else-if="r.state === 'empty'" class="muted" data-testid="row-empty">Nothing found</p>
        <ul v-else class="strip" :aria-label="`Results on ${r.source.name}`">
          <li v-for="item in results.get(r.source.id)?.data?.items ?? []" :key="item.id">
            <MediaCard :entry="item" />
          </li>
        </ul>
      </section>

      <section
        v-for="s in notSearchable"
        :key="s.id"
        class="row disabled"
        data-testid="search-row-unusable"
        :data-id="s.id"
        :data-access="sourceAccess(s)"
      >
        <header class="row-head">
          <span class="icon icon-fallback" aria-hidden="true">{{ s.name.charAt(0) }}</span>
          <span class="row-title">{{ s.name }}</span>
          <span class="row-lang">{{ formatLang(s.lang) }}</span>
          <span
            v-if="ACCESS_BADGE[sourceAccess(s)]"
            class="badge warn"
            :title="ACCESS_BADGE[sourceAccess(s)]!.title"
          >
            Not searched: {{ ACCESS_BADGE[sourceAccess(s)]!.text }}
          </span>
          <span class="spacer" />
          <button
            type="button"
            class="btn btn-small"
            data-action="open-extensions"
            @click="openInExtensions(s.extension.pkgName)"
          >
            Open in Extensions
          </button>
        </header>
      </section>
    </template>
  </PageLayout>
</template>

<style scoped>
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

.row.disabled .row-head > :not(.btn) {
  opacity: 0.6;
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

.row-name {
  padding: 0;
  border: 0;
  background: none;
  color: var(--color-text);
  font: inherit;
  font-weight: var(--font-weight-semibold);
  cursor: pointer;
}

.row-name:hover {
  color: var(--color-accent);
  text-decoration: underline;
}

.row-title {
  font-weight: var(--font-weight-semibold);
}

.row-lang {
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);
}

.spacer {
  flex: 1;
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
