<script setup lang="ts">
import { computed } from "vue";
import { RouterLink } from "vue-router";
import { isApiError } from "../api/client";
import { useBackendStore } from "../stores/backend";
import { useDetailsPage } from "../composables/useDetailsPage";
import { useChapters, useManga, useRefreshManga } from "../composables/useEntries";
import { resumeChapter } from "../utils/pagedNav";
import ChapterList from "../components/ChapterList.vue";
import AppIcon from "../components/AppIcon.vue";
import DetailsPanels from "../components/DetailsPanels.vue";
import EntryCategoriesButton from "../components/EntryCategoriesButton.vue";
import EntryHeader from "../components/EntryHeader.vue";
import ErrorNotice from "../components/ErrorNotice.vue";
import LibraryButton from "../components/LibraryButton.vue";
import PageLayout from "../components/PageLayout.vue";

/*
 * A manga's details: the stored entry with its chapters, refreshed from the source (upstream's
 * `fetchManga`, then `fetchChapters`) by the button, and by itself the first time an entry that was never fetched is
 * opened. A source's failure is shown above the stored data, which stays.
 *
 * "Start reading" / "Continue reading" opens the first unread chapter in the source's order in the
 * reader (where it stopped, if it was begun), and the chapter rows open the reader too.
 */
const props = defineProps<{ id: number }>();
const backend = useBackendStore();

const manga = useManga(() => props.id);
const entry = computed(() => manga.data.value);
const chapters = useChapters(() => (entry.value ? props.id : null));

const page = useDetailsPage({
  kind: "manga",
  id: () => props.id,
  entry,
  refresh: useRefreshManga(),
});

const resume = computed(() => resumeChapter(chapters.data.value ?? []));

const notStored = computed(
  () => isApiError(manga.error.value) && manga.error.value.code === "NOT_FOUND",
);
</script>

<template>
  <PageLayout :title="entry ? undefined : 'Manga'" fill>
    <div v-if="notStored" class="notice" data-testid="not-stored">
      <p>This manga isn't stored. Open it from a source in Browse.</p>
      <RouterLink to="/browse">Browse your manga sources</RouterLink>
    </div>
    <ErrorNotice
      v-else-if="manga.isError.value"
      :error="manga.error.value"
      @retry="manga.refetch()"
    />
    <p v-else-if="!entry" class="muted">
      {{ backend.ready ? "Loading…" : "Waiting for the backend…" }}
    </p>

    <DetailsPanels v-else>
      <template #info>
        <EntryHeader
          :entry="entry"
          :source-name="page.sourceName.value"
          :source-link="page.sourceLink.value"
        >
          <template v-if="resume" #primary>
            <RouterLink
              class="btn btn-accent"
              :to="{ name: 'reader', params: { id, chapterId: resume.chapter.id } }"
              data-action="resume"
              :title="resume.chapter.name"
            >
              <AppIcon name="play" :size="18" />
              <span class="ellipsis">{{
                resume.started ? `Continue: ${resume.chapter.name}` : "Start reading"
              }}</span>
            </RouterLink>
          </template>
          <template #actions>
            <LibraryButton
              :in-library="entry.inLibrary"
              :main="!resume"
              :disabled="page.libraryPending.value"
              @toggle="page.toggleLibrary()"
            />
            <EntryCategoriesButton v-if="entry.inLibrary" :id="id" kind="manga" />
            <RouterLink
              v-if="entry.inLibrary"
              class="btn btn-icon"
              :to="`/manga/${id}/migrate`"
              data-action="migrate"
              title="Migrate: move this manga to another source"
            >
              <AppIcon name="swap" />
              <span class="sr-only">Migrate</span>
            </RouterLink>
            <button
              type="button"
              class="btn btn-icon"
              :disabled="!page.usable.value || page.refreshing.value"
              data-action="refresh"
              :title="`Refresh from ${page.sourceName.value}`"
              @click="page.refreshNow()"
            >
              <AppIcon name="refresh" :class="{ spinning: page.refreshing.value }" />
              <span class="sr-only">{{
                page.refreshing.value ? "Refreshing\u2026" : "Refresh"
              }}</span>
            </button>
          </template>
        </EntryHeader>
      </template>

      <div class="notices">
        <ErrorNotice
          v-if="page.refreshError.value"
          :title="`Couldn't refresh from ${page.sourceName.value}`"
          :error="page.refreshError.value"
          data-testid="refresh-error"
          @retry="page.refreshNow()"
        />
        <ErrorNotice
          v-if="page.libraryError.value"
          title="Couldn't change the library"
          :error="page.libraryError.value"
        />
        <div
          v-if="page.sourceKnown.value && !page.usable.value"
          class="notice"
          data-testid="source-unusable"
        >
          <template v-if="!page.source.value">
            <p>Its source isn't installed, so it can't be refreshed. This is what is stored.</p>
          </template>
          <template v-else>
            <p v-if="page.access.value === 'untrusted'">
              {{ page.source.value.extension.name }}'s signing certificate isn't trusted, so it
              can't be refreshed. Trust it in Extensions.
            </p>
            <p v-else>
              {{ page.source.value.extension.name }} couldn't be loaded. Extensions shows why.
            </p>
            <button
              type="button"
              class="btn"
              data-action="open-extensions"
              @click="page.openExtensions()"
            >
              Open in Extensions
            </button>
          </template>
        </div>
      </div>

      <section class="children">
        <ErrorNotice
          v-if="chapters.isError.value"
          :error="chapters.error.value"
          @retry="chapters.refetch()"
        />
        <p v-else-if="chapters.isPending.value" class="muted">Loading the chapters…</p>
        <p
          v-else-if="page.refreshing.value && chapters.data.value?.length === 0"
          class="muted"
          data-testid="fetching"
        >
          Fetching the chapters from {{ page.sourceName.value }}…
        </p>
        <ChapterList v-else class="list" :manga-id="id" :chapters="chapters.data.value ?? []" />
      </section>
    </DetailsPanels>
  </PageLayout>
</template>

<style scoped>
.notices {
  display: grid;
  gap: var(--space-2);
}

.notices:empty {
  display: none;
}

.notice {
  display: grid;
  justify-items: start;
  gap: var(--space-2);
  padding: 14px 18px;
  border-radius: var(--radius-md);
  background: var(--color-fill);
}

.notice p,
.muted {
  margin: 0;
}

.muted {
  color: var(--color-text-tertiary);
}

.children {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--space-3);
  min-height: 0;
}

.list {
  flex: 1;
  min-height: 0;
}

.children > .muted {
  padding: 0 var(--space-2);
}

.ellipsis {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.spinning {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .spinning {
    animation: none;
  }
}
</style>
