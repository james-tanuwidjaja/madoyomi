<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import { useAssetUrl } from "../api/client";
import type { EntryStatus } from "../api/types";
import { formatStatus } from "../utils/format";

/**
 * What a details page's first panel shows: the cover (the backend's thumbnail route through `useAssetUrl`, so it
 * follows a backend restart; the title's first letter without one), the title, author and artist, the source, status
 * and genres, and the description, which is clamped to a few lines with "More". The page's main button goes in
 * `primary`, the others in `actions`, and anything about the entry's place (a season's parent) in `context`.
 */
const props = defineProps<{
  entry: {
    title: string;
    thumbnailUrl: string | null;
    author: string | null;
    artist: string | null;
    status: EntryStatus;
    genre: string[];
    description: string | null;
  };
  /** Links to the source page; null while the source isn't known (not installed). */
  sourceLink: string | null;
  sourceName: string;
}>();

defineSlots<{ primary(): unknown; actions(): unknown; context(): unknown }>();

const cover = useAssetUrl(() => props.entry.thumbnailUrl);
const failed = ref(false);
watch(cover, () => (failed.value = false));
const initial = computed(() => props.entry.title.trim().charAt(0).toUpperCase() || "?");

const people = computed(() => {
  const { author, artist } = props.entry;
  if (author && artist && author !== artist) return `${author} · ${artist}`;
  return author || artist || "";
});

const description = computed(() => props.entry.description?.trim() ?? "");
const expanded = ref(false);
/** A rough "longer than the clamp" check: the clamp itself is CSS, which can't be measured in a test. */
const long = computed(
  () => description.value.length > 320 || description.value.split("\n").length > 4,
);
</script>

<template>
  <header class="entry-header">
    <span class="cover">
      <img
        v-if="cover && !failed"
        :src="cover"
        alt=""
        decoding="async"
        data-testid="entry-cover"
        @error="failed = true"
      />
      <span v-else class="cover-fallback" aria-hidden="true">{{ initial }}</span>
    </span>
    <div class="names">
      <h1 data-testid="entry-title">{{ entry.title }}</h1>
      <p v-if="people" class="people" data-testid="entry-people">{{ people }}</p>
      <RouterLink v-if="sourceLink" :to="sourceLink" class="source" data-testid="entry-source">{{
        sourceName
      }}</RouterLink>
      <span v-else class="people" data-testid="entry-source">{{ sourceName }}</span>
      <slot name="context" />
    </div>
    <ul class="facts" aria-label="Status and genres">
      <li class="badge" data-testid="entry-status">{{ formatStatus(entry.status) }}</li>
      <li v-for="g in entry.genre" :key="g" class="badge">{{ g }}</li>
    </ul>
    <div class="buttons">
      <slot name="primary" />
      <div class="actions"><slot name="actions" /></div>
    </div>
    <div v-if="description" class="description-block">
      <p
        class="description"
        :class="{ clamped: long && !expanded }"
        data-testid="entry-description"
      >
        {{ description }}
      </p>
      <button
        v-if="long"
        type="button"
        class="btn btn-small"
        data-action="toggle-description"
        @click="expanded = !expanded"
      >
        {{ expanded ? "Less" : "More" }}
      </button>
    </div>
  </header>
</template>

<style scoped>
/* minmax(0, ...): a long episode name in the main button is cut off, not wider than the panel */
.entry-header,
.buttons {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
}

.entry-header {
  gap: 14px;
}

.cover {
  position: relative;
  display: block;
  overflow: hidden;
  width: 188px;
  max-width: 100%;
  aspect-ratio: 2 / 3;
  margin: 0 auto;
  border-radius: 20px;
  background: var(--color-surface-sunken);
}

/* A shorter window: a smaller cover, so the buttons stay in view */
@media (max-height: 760px) {
  .cover {
    width: 140px;
  }
}

.cover img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.cover-fallback {
  display: grid;
  height: 100%;
  place-items: center;
  color: var(--color-text-tertiary);
  font-family: var(--font-family-display);
  font-size: var(--font-size-title);
}

.names {
  display: grid;
  gap: 3px;
  justify-items: center;
  min-width: 0;
  text-align: center;
}

h1 {
  margin: 0;
  font-family: var(--font-family-display);
  font-size: 25px;
  font-weight: var(--font-weight-bold);
  letter-spacing: -0.01em;
  line-height: 1.2;
  overflow-wrap: anywhere;
  text-wrap: balance;
}

.people {
  margin: 0;
  color: var(--color-text-secondary);
}

.source {
  font-weight: var(--font-weight-semibold);
  text-decoration: none;
}

.source:hover {
  text-decoration: underline;
}

.facts {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  justify-content: center;
  margin: 0;
  padding: 0;
  list-style: none;
}

.buttons {
  gap: var(--space-2);
}

/* The page's own buttons, from its slots */
.buttons > :slotted(.btn) {
  width: 100%;
  min-height: 46px;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.actions > :slotted(.btn) {
  min-height: 42px;
}

.actions > :slotted(.btn-icon) {
  width: 42px;
}

.actions > :slotted(.btn:not(.btn-icon)) {
  flex: 1 1 auto;
  padding: 0 10px;
}

.description-block {
  display: grid;
  gap: var(--space-2);
  justify-items: start;
}

.description {
  margin: 0;
  color: var(--color-text-secondary);
  overflow-wrap: anywhere;
  white-space: pre-line;
}

.description.clamped {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 8;
}
</style>
