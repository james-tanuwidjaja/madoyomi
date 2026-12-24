<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import { useAssetUrl } from "../api/client";
import type { EntrySummary } from "../api/types";
import AppIcon from "./AppIcon.vue";

/**
 * A browse or library card: the cover, the title and an "In library" mark, linking to the entry's details. The
 * cover is the backend's thumbnail route (`thumbnailUrl`, which applies the source's headers), with
 * `?token=` added by `useAssetUrl`, so it follows a backend restart. Without a cover, or when it fails, the card
 * shows the title's first letter.
 */
/**
 * `hideLibraryBadge`: for the Library itself, where every card is in it. `selectable` (the Library's selection):
 * the card is a toggle button instead of a link, `selected` marks it, and a click emits `select` with the event (for
 * Shift+click ranges). `count`: the unwatched/unread badge, shown above 0. `newCount`:
 * the "N new" mark of an entry a library update check found new items in, until it is opened. `downloaded`:
 * How many of its chapters (or episodes) are downloaded, shown above 0. `detail`: a line added to the card's tooltip
 * under the title (the Library's release date).
 */
const props = defineProps<{
  entry: EntrySummary;
  hideLibraryBadge?: boolean;
  selectable?: boolean;
  selected?: boolean;
  count?: number;
  newCount?: number;
  downloaded?: number;
  detail?: string;
}>();
const emit = defineEmits<{ select: [event: MouseEvent] }>();

const cover = useAssetUrl(() => props.entry.thumbnailUrl);
const failed = ref(false);
// a new URL (a backend restart's new port) gets another try
watch(cover, () => (failed.value = false));

const initial = computed(() => props.entry.title.trim().charAt(0).toUpperCase() || "?");
const countLabel = computed(() => {
  const n = props.count ?? 0;
  const what = props.entry.kind === "anime" ? "unwatched" : "unread";
  return `${n.toLocaleString("en-US")} ${what}`;
});
</script>

<template>
  <component
    :is="selectable ? 'button' : RouterLink"
    v-bind="
      selectable
        ? { type: 'button', 'aria-pressed': !!selected }
        : { to: `/${entry.kind}/${entry.id}` }
    "
    class="media"
    :class="{ selectable, selected }"
    data-testid="media-card"
    :data-id="entry.id"
    :title="detail ? `${entry.title}\n${detail}` : entry.title"
    @click="selectable && emit('select', $event)"
  >
    <span class="cover">
      <img
        v-if="cover && !failed"
        :src="cover"
        alt=""
        loading="lazy"
        decoding="async"
        @error="failed = true"
      />
      <span v-else class="cover-fallback" aria-hidden="true">{{ initial }}</span>
      <span v-if="entry.inLibrary && !hideLibraryBadge" class="in-library" data-testid="in-library"
        ><AppIcon name="check" :size="14" />In library</span
      >
      <span
        v-if="(count ?? 0) > 0"
        class="count"
        data-testid="unread-count"
        :title="countLabel"
        :aria-label="countLabel"
        >{{ count!.toLocaleString("en-US") }}</span
      >
      <span
        v-if="(newCount ?? 0) > 0"
        class="new"
        data-testid="new-count"
        :title="`${newCount!.toLocaleString('en-US')} new since you last opened it`"
        >{{ newCount!.toLocaleString("en-US") }} new</span
      >
      <span
        v-if="(downloaded ?? 0) > 0"
        class="downloaded"
        data-testid="downloaded-count"
        :title="`${downloaded!.toLocaleString('en-US')} downloaded`"
        :aria-label="`${downloaded!.toLocaleString('en-US')} downloaded`"
        >↓ {{ downloaded!.toLocaleString("en-US") }}</span
      >
      <span v-if="selectable" class="check" :class="{ on: selected }" aria-hidden="true"
        ><AppIcon v-if="selected" name="check" :size="16"
      /></span>
    </span>
    <span class="title">{{ entry.title }}</span>
  </component>
</template>

<style scoped>
.media {
  display: grid;
  gap: 10px;
  color: var(--color-text);
  text-decoration: none;
}

.media:focus-visible {
  border-radius: 20px;
  outline-offset: 4px;
}

button.media {
  width: 100%;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  text-align: start;
  cursor: pointer;
}

.cover {
  position: relative;
  display: block;
  overflow: hidden;
  aspect-ratio: 2 / 3;
  border-radius: 20px;
  background: var(--color-surface-sunken);
}

/* A hairline on the cover, so a cover in the page's colour still has an edge; it brightens the cover on hover */
.cover::after {
  position: absolute;
  inset: 0;
  border: 1px solid var(--color-border);
  border-radius: inherit;
  content: "";
  pointer-events: none;
  transition: background-color var(--duration-fast) var(--easing-standard);
}

.media:hover .cover::after {
  background: rgb(255 255 255 / 10%);
}

.media.selected .cover {
  outline: 3px solid var(--color-accent);
  outline-offset: 2px;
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

.count,
.downloaded,
.new,
.in-library {
  position: absolute;
  z-index: 1;
  padding: 0 9px;
  border-radius: var(--radius-pill);
  font-size: var(--font-size-caption);
  font-weight: var(--font-weight-bold);
  line-height: 24px;
}

.count {
  top: 9px;
  left: 9px;
  min-width: 26px;
  background: var(--color-accent);
  color: var(--color-on-accent);
  text-align: center;
}

/* On a cover, whatever the theme: white for what is new, dark for what is only a fact */
.new {
  bottom: 9px;
  left: 9px;
  background: #ffffff;
  color: #18181b;
}

.downloaded,
.in-library {
  background: rgb(24 24 27 / 86%);
  color: #ffffff;
}

.downloaded {
  right: 9px;
  bottom: 9px;
}

.in-library {
  top: 9px;
  left: 9px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.check {
  position: absolute;
  top: 9px;
  right: 9px;
  z-index: 1;
  display: grid;
  width: 26px;
  height: 26px;
  place-items: center;
  border: 2px solid #ffffff;
  border-radius: 50%;
  background: rgb(24 24 27 / 60%);
}

.check.on {
  border-color: var(--color-accent);
  background: var(--color-accent);
  color: var(--color-on-accent);
}

.title {
  overflow: hidden;
  padding: 0 2px;
  font-weight: var(--font-weight-semibold);
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
