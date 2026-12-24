<script setup lang="ts">
import { computed } from "vue";
import { RouterLink } from "vue-router";
import { api } from "../api/client";
import { useLibrary } from "../composables/useEntries";
import { useSources } from "../composables/useSources";
import { useBackendStore } from "../stores/backend";
import { useMediaKindStore } from "../stores/mediaKind";
import { formatCount, formatLang } from "../utils/format";
import { entriesBySource, sourceLabel } from "../utils/migration";
import { ACCESS_BADGE, sourceAccess } from "../utils/sources";
import BrowseTabs from "../components/BrowseTabs.vue";
import GlobalSearchBox from "../components/GlobalSearchBox.vue";
import ErrorNotice from "../components/ErrorNotice.vue";
import PageLayout from "../components/PageLayout.vue";

/*
 * Browse's Migrate tab (`/browse/migrate`): every source the library's titles of the current kind come from, with
 * how many, installed ones first and then those that aren't installed any more (a source that stopped working is
 * the usual reason to migrate). A row opens its titles (MigrateTitlesView), to move several at once.
 */
const backend = useBackendStore();
const mediaKind = useMediaKindStore();
const kind = computed(() => mediaKind.kind);
const library = useLibrary(kind);
const sources = useSources(kind);

const rows = computed(() => entriesBySource(library.data.value ?? [], sources.data.value ?? []));
const pending = computed(() => library.isPending.value || sources.isPending.value);
</script>

<template>
  <PageLayout title="Browse" :subtitle="`Move ${kind} to another source`" hide-title>
    <template #search><GlobalSearchBox :kind="kind" /></template>
    <BrowseTabs current="migrate" />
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
    <p v-else-if="rows.length === 0" class="muted" data-testid="migrate-empty">
      No {{ kind }} in your library yet.
    </p>
    <template v-else>
      <p class="muted">
        Pick the source to move titles away from. You can also migrate one title from its page.
      </p>
      <ul class="list" data-testid="migrate-source-list">
        <li
          v-for="r in rows"
          :key="r.sourceId"
          class="row"
          data-testid="migrate-source-row"
          :data-id="r.sourceId"
        >
          <RouterLink :to="`/browse/migrate/${r.sourceId}`" class="row-link">
            <img
              v-if="r.source && api.assetUrl(r.source.iconUrl)"
              class="icon"
              :src="api.assetUrl(r.source.iconUrl) ?? undefined"
              alt=""
              width="40"
              height="40"
              loading="lazy"
            />
            <span v-else class="icon icon-fallback" aria-hidden="true">
              {{ sourceLabel(r.sourceId, r.source).charAt(0) }}
            </span>
            <span class="row-main">
              <span class="row-title">{{ sourceLabel(r.sourceId, r.source) }}</span>
              <span class="row-sub">
                {{ formatCount(r.entries.length, "title", "titles") }} in your library
                <template v-if="r.source">&middot; {{ formatLang(r.source.lang) }}</template>
              </span>
            </span>
            <span
              v-if="r.source && ACCESS_BADGE[sourceAccess(r.source)]"
              class="badge warn"
              :title="ACCESS_BADGE[sourceAccess(r.source)]!.title"
            >
              {{ ACCESS_BADGE[sourceAccess(r.source)]!.text }}
            </span>
            <span v-else-if="!r.source" class="badge warn">Not installed</span>
          </RouterLink>
        </li>
      </ul>
    </template>
  </PageLayout>
</template>

<style scoped>
.list {
  display: grid;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.row {
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  transition: background-color var(--duration-fast) var(--easing-standard);
}

.row:hover {
  background: var(--color-surface-hover);
}

.row-link {
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
  min-height: 64px;
  padding: 10px 14px;
  border-radius: inherit;
  color: var(--color-text);
  text-decoration: none;
}

.icon {
  flex: none;
  width: 40px;
  height: 40px;
  border-radius: var(--radius-sm);
}

.icon-fallback {
  display: grid;
  place-items: center;
  background: var(--color-fill);
  color: var(--color-text-secondary);
  font-weight: var(--font-weight-semibold);
}

.row-main {
  display: grid;
  flex: 1;
  min-width: 0;
}

.row-sub {
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);
}

.muted {
  margin: 0;
  color: var(--color-text-tertiary);
}

.row-title {
  font-weight: var(--font-weight-semibold);
}
</style>
