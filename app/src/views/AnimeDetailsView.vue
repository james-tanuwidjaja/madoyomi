<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink, RouterView, useRoute, useRouter } from "vue-router";
import { movePlayback } from "../api/operations";
import { usePlayerWindowSupport } from "../composables/usePlayerSettings";
import { usePlaybackStore } from "../stores/playback";
import { isApiError } from "../api/client";
import { useBackendStore } from "../stores/backend";
import type { EntrySummary } from "../api/types";
import { useDetailsPage } from "../composables/useDetailsPage";
import { useAnime, useEpisodes, useRefreshAnime, useSeasons } from "../composables/useEntries";
import { resumeEpisode } from "../utils/progress";
import AppIcon from "../components/AppIcon.vue";
import DetailsPanels from "../components/DetailsPanels.vue";
import EntryCategoriesButton from "../components/EntryCategoriesButton.vue";
import EntryHeader from "../components/EntryHeader.vue";
import EpisodeList from "../components/EpisodeList.vue";
import ErrorNotice from "../components/ErrorNotice.vue";
import MediaCard from "../components/MediaCard.vue";
import LibraryButton from "../components/LibraryButton.vue";
import PageLayout from "../components/PageLayout.vue";
import VirtualGrid from "../components/VirtualGrid.vue";

/*
 * An anime's details: the stored entry with its episodes, or, for a `Seasons` entry, its seasons
 * (entries of their own, linking to their details). Refreshed from the source by the button, and by itself the first
 * time an entry that was never fetched is opened; a source's failure is shown above the stored data, which stays.
 *
 * "Start watching" / "Continue" plays the episode to go on with, as its Play button does.
 *
 * `?play=<episodeId>` (History's Resume) opens that episode's picker once the list has it, and is then
 * dropped from the URL so a reload doesn't open it again.
 *
 * The player view (`/anime/:id/watch`, episodes in the Madoyomi window) is its child route, drawn over it: this page
 * stays mounted under it with the episode list's next-episode offer and video picker. While an episode of this anime
 * plays in a separate mpv window, "Watch in Madoyomi" continues it in the app's window from where it is.
 */
const props = defineProps<{ id: number }>();
const backend = useBackendStore();

const anime = useAnime(() => props.id);
const entry = computed(() => anime.data.value);
const isSeasons = computed(() => entry.value?.fetchType === "Seasons");
const episodes = useEpisodes(() => (entry.value && !isSeasons.value ? props.id : null));
const seasons = useSeasons(() => (isSeasons.value ? props.id : null));
const parent = useAnime(() => entry.value?.parentId ?? null);

const page = useDetailsPage({
  kind: "anime",
  id: () => props.id,
  entry,
  refresh: useRefreshAnime(),
});

const route = useRoute();
const router = useRouter();
const playOnOpen = computed(() => {
  const v = Number(route.query.play);
  return Number.isInteger(v) && v > 0 ? v : null;
});
function onPlayOpened() {
  const query = { ...route.query };
  delete query.play;
  void router.replace({ query });
}

// An episode of this anime playing in a separate mpv window can continue in the Madoyomi window
const playback = usePlaybackStore();
const windowSupport = usePlayerWindowSupport();
const separateSession = computed(() => {
  const s = playback.session;
  return s &&
    s.animeId === props.id &&
    s.window === "SEPARATE" &&
    s.state === "RUNNING" &&
    windowSupport.data.value?.available
    ? s
    : null;
});
const moving = ref(false);
async function watchInApp() {
  const s = separateSession.value;
  if (!s || moving.value) return;
  moving.value = true;
  try {
    playback.started(await movePlayback(s.id, "APP"));
  } catch (e) {
    console.warn("watch in Madoyomi:", e);
  } finally {
    moving.value = false;
  }
}

// The main button plays through the episode list, which knows downloads, the picker and where an episode stopped
const episodeList = ref<InstanceType<typeof EpisodeList> | null>(null);
const resume = computed(() => resumeEpisode(episodes.data.value ?? []));

const notStored = computed(
  () => isApiError(anime.error.value) && anime.error.value.code === "NOT_FOUND",
);

const seasonCards = computed<EntrySummary[]>(() =>
  (seasons.data.value ?? []).map((s) => ({
    kind: "anime",
    id: s.id,
    title: s.title,
    thumbnailUrl: s.thumbnailUrl,
    inLibrary: s.inLibrary,
  })),
);
</script>

<template>
  <PageLayout :title="entry ? undefined : 'Anime'" fill>
    <div v-if="notStored" class="notice" data-testid="not-stored">
      <p>This anime isn't stored. Open it from a source in Browse.</p>
      <RouterLink to="/browse">Browse your anime sources</RouterLink>
    </div>
    <ErrorNotice
      v-else-if="anime.isError.value"
      :error="anime.error.value"
      @retry="anime.refetch()"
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
          <template #context>
            <p v-if="entry.parentId" class="muted context" data-testid="season-of">
              <span v-if="entry.seasonNumber >= 0">Season {{ entry.seasonNumber }} of </span>
              <span v-else>A season of </span>
              <RouterLink :to="`/anime/${entry.parentId}`">{{
                parent.data.value?.title ?? "its series"
              }}</RouterLink>
            </p>
          </template>
          <template v-if="resume" #primary>
            <button
              type="button"
              class="btn btn-accent"
              data-action="resume"
              :title="resume.episode.name"
              @click="episodeList?.play(resume.episode.id)"
            >
              <AppIcon name="play" :size="18" />
              <span class="ellipsis">{{
                resume.started ? `Continue: ${resume.episode.name}` : "Start watching"
              }}</span>
            </button>
          </template>
          <template #actions>
            <LibraryButton
              :in-library="entry.inLibrary"
              :main="!resume"
              :disabled="page.libraryPending.value"
              @toggle="page.toggleLibrary()"
            />
            <EntryCategoriesButton v-if="entry.inLibrary" :id="id" kind="anime" />
            <RouterLink
              v-if="entry.inLibrary"
              class="btn btn-icon"
              :to="`/anime/${id}/migrate`"
              data-action="migrate"
              title="Migrate: move this anime to another source"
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
            <button
              v-if="separateSession"
              type="button"
              class="btn"
              :disabled="moving"
              data-action="watch-in-app"
              title="Continue this episode in the Madoyomi window, from where it is"
              @click="watchInApp()"
            >
              {{ moving ? "Moving\u2026" : "Watch in Madoyomi" }}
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

      <section v-if="isSeasons" class="children" aria-label="Seasons">
        <ErrorNotice
          v-if="seasons.isError.value"
          :error="seasons.error.value"
          @retry="seasons.refetch()"
        />
        <p v-else-if="seasons.isPending.value" class="muted">Loading the seasons…</p>
        <p v-else-if="seasonCards.length === 0" class="muted" data-testid="seasons-none">
          {{
            page.refreshing.value
              ? `Fetching the seasons from ${page.sourceName.value}…`
              : "No seasons yet."
          }}
        </p>
        <template v-else>
          <p class="muted">
            {{ seasonCards.length }} {{ seasonCards.length === 1 ? "season" : "seasons" }}
          </p>
          <VirtualGrid
            class="grid"
            :items="seasonCards"
            :item-key="(s) => s.id"
            label="Seasons"
            data-testid="seasons"
          >
            <template #default="{ item }">
              <MediaCard :entry="item" />
            </template>
          </VirtualGrid>
        </template>
      </section>
      <section v-else class="children">
        <ErrorNotice
          v-if="episodes.isError.value"
          :error="episodes.error.value"
          @retry="episodes.refetch()"
        />
        <p v-else-if="episodes.isPending.value" class="muted">Loading the episodes…</p>
        <p
          v-else-if="page.refreshing.value && episodes.data.value?.length === 0"
          class="muted"
          data-testid="fetching"
        >
          Fetching the episodes from {{ page.sourceName.value }}…
        </p>
        <EpisodeList
          v-else
          ref="episodeList"
          class="list"
          :anime-id="id"
          :episodes="episodes.data.value ?? []"
          :source-id="entry.sourceId"
          :source-name="page.sourceName.value"
          :play-on-open="playOnOpen"
          @play-opened="onPlayOpened"
        />
      </section>
    </DetailsPanels>
  </PageLayout>
  <!-- the player view (/anime/:id/watch): over this page, which stays mounted under it -->
  <RouterView />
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

.context {
  color: var(--color-text-secondary);
}

.children {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--space-3);
  min-height: 0;
}

.list,
.grid {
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
