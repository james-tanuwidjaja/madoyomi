<script setup lang="ts">
import { computed, provide, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { ToggleGroupItem, ToggleGroupRoot } from "reka-ui";
import type { AcceptableValue } from "reka-ui";
import type { MediaKind } from "../api/types";
import type { NavItem } from "../router";
import { useChangelogStore } from "../stores/changelog";
import { useMediaKindStore } from "../stores/mediaKind";
import { useNewFeaturesStore } from "../stores/newFeatures";
import { useUpdateMarks } from "../composables/useLibraryUpdates";
import { useDownloadQueue } from "../composables/useDownloads";
import { queueCounts } from "../utils/downloads";
import { openExternal } from "../utils/openExternal";
import { userGuideUrl } from "../utils/userGuide";
import { useBack } from "../composables/useBack";
import { createShellSlots, shellSlotsKey } from "../composables/useShellSlots";
import AppIcon from "./AppIcon.vue";
import AppUpdateDialog from "./AppUpdateDialog.vue";
import ChangelogDialog from "./ChangelogDialog.vue";
import NewFeatures from "./NewFeatures.vue";
import VersionButton from "./VersionButton.vue";

/**
 * The app shell: a slim rail with the Back button, the sections, Help, Settings and the version (which opens the
 * changelog); a top bar with the anime/manga switch and what the page puts there (its search box and its main action, see ShellSlot.vue); and the page (the slot).
 * After an update, What's new shows above Help while a new feature wasn't clicked, and opens the notification that lists
 * them (NewFeatures).
 * Help opens the user guide in the browser, at the page about what is open. The window keeps its native Windows title
 * bar, which is the drag region.
 */
const route = useRoute();
const router = useRouter();
const mediaKind = useMediaKindStore();
const changelog = useChangelogStore();
const features = useNewFeaturesStore();
// Back to the page before; off on the first page
const nav = useBack();
// The parts of the top bar a page fills, set to their elements below
const topBar = createShellSlots();
provide(shellSlotsKey, topBar);

const items: { id: NavItem; label: string; to: string }[] = [
  { id: "library", label: "Library", to: "/library" },
  { id: "updates", label: "Updates", to: "/updates" },
  { id: "history", label: "History", to: "/history" },
  { id: "browse", label: "Browse", to: "/browse" },
  { id: "extensions", label: "Extensions", to: "/extensions" },
  { id: "downloads", label: "Downloads", to: "/downloads" },
];
const settings = { id: "settings" as const, label: "Settings", to: "/settings" };

// Updates shows how many new episodes or chapters the kind's entries got since they were opened
// and Downloads how many of the kind are queued or downloading
const marks = useUpdateMarks(() => mediaKind.kind);
const downloadQueue = useDownloadQueue();
const badges = computed<Partial<Record<NavItem, string>>>(() => {
  const label = (n: number) => (n > 99 ? "99+" : String(n));
  const n = marks.total.value;
  const active = queueCounts(downloadQueue.data.value, mediaKind.kind).active;
  return {
    ...(n > 0 ? { updates: label(n) } : {}),
    ...(active > 0 ? { downloads: label(active) } : {}),
  };
});

// The section of the last page that has one of its own. A details page opened from Browse keeps Browse marked rather
// than jumping to Library; opened directly, it marks its default.
const lastSection = ref<NavItem | undefined>();
watch(
  () => route.meta,
  (meta) => {
    if (!meta.navFromPrevious) lastSection.value = meta.nav;
  },
  { immediate: true },
);
const active = computed(() =>
  route.meta.navFromPrevious ? (lastSection.value ?? route.meta.nav) : route.meta.nav,
);

function onKind(value: AcceptableValue | AcceptableValue[]) {
  // A single toggle group can be emptied by clicking the active item; the switch always has one kind.
  if (value === "anime" || value === "manga") mediaKind.set(value as MediaKind);
}

const guideUrl = computed(() => userGuideUrl(route));

// A route of one kind (a details page, a source) doesn't fit the other kind: go to its section's list, the one the
// rail marks.
watch(
  () => mediaKind.kind,
  (kind) => {
    let target = route.meta.kindScopedTo;
    if (route.meta.navFromPrevious) {
      target = [...items, settings].find((i) => i.id === active.value)?.to ?? target;
    }
    const routeKind = route.meta.kind;
    if (target && routeKind !== kind) void router.push(target);
  },
);
</script>

<template>
  <div class="shell">
    <nav class="rail" aria-label="Main">
      <button
        type="button"
        class="btn btn-plain btn-icon"
        data-action="shell-back"
        aria-label="Back"
        title="Back (Alt+Left)"
        :disabled="!nav.canGoBack.value"
        @click="nav.back()"
      >
        <AppIcon name="back" />
      </button>

      <ul class="nav-list">
        <li v-for="item in items" :key="item.id">
          <RouterLink
            :to="item.to"
            class="nav-item"
            :class="{ active: active === item.id }"
            :aria-current="active === item.id ? 'page' : undefined"
            :data-nav="item.id"
          >
            <span class="nav-icon">
              <AppIcon :name="item.id" :size="21" />
              <span
                v-if="badges[item.id]"
                class="nav-badge"
                :data-testid="`nav-badge-${item.id}`"
                :aria-label="
                  item.id === 'downloads'
                    ? `${badges[item.id]} downloading or queued`
                    : `${badges[item.id]} new`
                "
                >{{ badges[item.id] }}</span
              >
            </span>
            <span>{{ item.label }}</span>
          </RouterLink>
        </li>
      </ul>

      <button
        v-if="features.unopened.length"
        type="button"
        class="nav-item whats-new"
        data-action="show-new-features"
        :aria-expanded="features.open"
        title="See the new features"
        @click="features.toggle()"
      >
        <span class="nav-icon">
          <AppIcon name="sparkle" :size="21" />
          <span
            class="nav-badge"
            data-testid="nav-badge-new"
            :aria-label="`${features.unopened.length} not opened yet`"
            >{{ features.unopened.length }}</span
          >
        </span>
        <span>What's new</span>
      </button>
      <a
        :href="guideUrl"
        class="nav-item"
        data-action="help"
        title="Open the user guide in your browser"
        @click.prevent="openExternal(guideUrl)"
      >
        <span class="nav-icon"><AppIcon name="help" :size="21" /></span>
        <span>Help</span>
      </a>
      <RouterLink
        :to="settings.to"
        class="nav-item"
        :class="{ active: active === settings.id }"
        :aria-current="active === settings.id ? 'page' : undefined"
        :data-nav="settings.id"
      >
        <span class="nav-icon"><AppIcon :name="settings.id" :size="21" /></span>
        <span>{{ settings.label }}</span>
      </RouterLink>
      <VersionButton v-if="changelog.version" class="rail-version" :version="changelog.version" />
    </nav>

    <header class="top-bar">
      <ToggleGroupRoot
        type="single"
        class="segmented kind-switch"
        aria-label="Anime or manga"
        :model-value="mediaKind.kind"
        @update:model-value="onKind"
      >
        <ToggleGroupItem value="anime" class="segment">Anime</ToggleGroupItem>
        <ToggleGroupItem value="manga" class="segment">Manga</ToggleGroupItem>
      </ToggleGroupRoot>
      <div :ref="topBar.search" class="top-search" />
      <div :ref="topBar.actions" class="top-actions" />
    </header>

    <main class="content">
      <slot />
    </main>
    <!-- The app's own update, checked on start when the setting is on -->
    <AppUpdateDialog />
    <ChangelogDialog />
    <NewFeatures />
  </div>
</template>

<style scoped>
.shell {
  display: grid;
  grid-template-rows: 74px minmax(0, 1fr);
  grid-template-columns: 92px minmax(0, 1fr);
  height: 100vh;
  background: var(--color-surface);
}

.rail {
  display: flex;
  flex-direction: column;
  grid-row: 1 / -1;
  align-items: center;
  gap: 12px;
  min-height: 0;
  padding: var(--space-4) 0;
  overflow-y: auto;
  border-right: 1px solid var(--color-border);
  background: var(--color-bg);
  scrollbar-width: none;
}

.nav-list {
  display: grid;
  flex: 1;
  align-content: start;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.nav-item {
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: center;
  gap: var(--space-1);
  width: 80px;
  border-radius: var(--radius-sm);
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);
  text-decoration: none;
}

.whats-new {
  padding: 0;
  border: 0;
  background: none;
  font-family: inherit;
  cursor: pointer;
}

.nav-icon {
  position: relative;
  display: grid;
  place-items: center;
  width: 56px;
  height: 34px;
  border-radius: var(--radius-pill);
  transition: background-color var(--duration-fast) var(--easing-standard);
}

.nav-item:hover {
  color: var(--color-text);
}

.nav-item:hover .nav-icon {
  background: var(--color-fill);
}

.nav-item.active {
  color: var(--color-text);
  font-weight: var(--font-weight-semibold);
}

.nav-item.active .nav-icon {
  background: var(--color-accent-soft);
  color: var(--color-accent-text);
}

.nav-badge {
  position: absolute;
  top: -5px;
  right: 1px;
  min-width: 20px;
  padding: 0 6px;
  border-radius: var(--radius-pill);
  background: var(--color-accent);
  color: var(--color-on-accent);
  font-size: var(--font-size-caption);
  font-weight: var(--font-weight-bold);
  line-height: 20px;
  text-align: center;
}

.rail-version {
  flex: none;
  color: var(--color-text-tertiary);
  font-size: var(--font-size-caption);
}

/* The search box is in the middle of what the switch and the actions leave, which take equal sides while they fit */
.top-bar {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  min-width: 0;
  padding: 0 36px;
}

.kind-switch {
  flex: 1 0 200px;
  max-width: 200px;
}

.kind-switch .segment {
  min-height: 36px;
}

.top-search {
  display: flex;
  flex: 1 1 440px;
  justify-content: center;
  min-width: 0;
}

.top-actions {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-2);
  min-width: 200px;
}

.content {
  min-width: 0;
  min-height: 0;
  overflow: auto;
}

@media (max-height: 660px) {
  .rail,
  .nav-list {
    gap: 6px;
  }
}
</style>
