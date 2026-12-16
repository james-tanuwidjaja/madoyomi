<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import type { EntrySummary, MediaKind, Source } from "../api/types";
import { useAnime, useManga } from "../composables/useEntries";
import { useMigrateEntry } from "../composables/useMigration";
import { useSources } from "../composables/useSources";
import { useBackendStore } from "../stores/backend";
import { useMigrationOptionsStore } from "../stores/migrationOptions";
import { sourceLabel } from "../utils/migration";
import ErrorNotice from "../components/ErrorNotice.vue";
import MediaCard from "../components/MediaCard.vue";
import MigrateDialog from "../components/MigrateDialog.vue";
import MigrationSearch from "../components/MigrationSearch.vue";
import PageLayout from "../components/PageLayout.vue";

/*
 * Migrating one title (`/anime/:id/migrate`, `/manga/:id/migrate`, from the details page's Migrate button): the
 * old title on top, then its title searched on the kind's other sources (MigrationSearch). Picking a card opens the
 * migrate dialog; when it's done, the new title's page replaces this one.
 */
const props = defineProps<{ kind: MediaKind; id: number }>();
const backend = useBackendStore();
const router = useRouter();

const anime = useAnime(() => (props.kind === "anime" ? props.id : null));
const manga = useManga(() => (props.kind === "manga" ? props.id : null));
const query = computed(() => (props.kind === "anime" ? anime : manga));
const entry = computed<(EntrySummary & { sourceId: string }) | undefined>(() => {
  const e = query.value.data.value;
  return e ? { ...e, kind: props.kind } : undefined;
});

const sources = useSources(() => props.kind);
const oldSource = computed(() => sources.data.value?.find((s) => s.id === entry.value?.sourceId));
const oldSourceName = computed(() =>
  entry.value ? sourceLabel(entry.value.sourceId, oldSource.value) : "",
);

const picked = ref<{ entry: EntrySummary; source: Source } | null>(null);
const dialogOpen = ref(false);
const migrate = useMigrateEntry();
const migrationOptions = useMigrationOptionsStore();

function pick(e: EntrySummary, source: Source) {
  picked.value = { entry: e, source };
  migrate.reset();
  dialogOpen.value = true;
}

async function confirm(keepOld: boolean) {
  const target = picked.value;
  if (!target || migrate.isPending.value) return;
  try {
    const result = await migrate.mutateAsync({
      kind: props.kind,
      fromId: props.id,
      toId: target.entry.id,
      options: { ...migrationOptions.options },
      keepOld,
    });
    dialogOpen.value = false;
    void router.replace(`/${props.kind}/${result.targetId}`);
  } catch {
    // shown in the dialog
  }
}
</script>

<template>
  <PageLayout title="Migrate" :subtitle="entry?.title" :back="`/${kind}/${id}`">
    <ErrorNotice v-if="query.isError.value" :error="query.error.value" @retry="query.refetch()" />
    <p v-else-if="!entry" class="muted">
      {{ backend.ready ? "Loading\u2026" : "Waiting for the backend\u2026" }}
    </p>
    <template v-else>
      <section class="current" data-testid="migrate-current">
        <div class="cover"><MediaCard :entry="entry" hide-library-badge /></div>
        <div class="about">
          <p class="from">
            Now on <strong>{{ oldSourceName }}</strong>
          </p>
          <p class="muted">
            Pick the same {{ kind }} on another source. Its
            {{ kind === "anime" ? "episodes" : "chapters" }} are fetched before anything moves.
          </p>
        </div>
      </section>

      <MigrationSearch
        :kind="kind"
        :query="entry.title"
        :exclude-source-id="entry.sourceId"
        :selected-id="picked?.entry.id ?? null"
        @pick="pick"
      />

      <MigrateDialog
        v-model:open="dialogOpen"
        :kind="kind"
        :from="{ title: entry.title, sourceName: oldSourceName }"
        :to="picked ? { title: picked.entry.title, sourceName: picked.source.name } : undefined"
        :pending="migrate.isPending.value"
        :error="migrate.error.value"
        @confirm="confirm"
      />
    </template>
  </PageLayout>
</template>

<style scoped>
.current {
  display: flex;
  align-items: center;
  gap: var(--space-4);
}

.cover {
  flex: none;
  width: 110px;
}

.about {
  display: grid;
  gap: var(--space-1);
}

.about p {
  margin: 0;
}

.muted {
  margin: 0;
  color: var(--color-text-tertiary);
}
</style>
