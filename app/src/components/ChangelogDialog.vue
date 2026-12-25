<script setup lang="ts">
import { computed, watch } from "vue";
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from "reka-ui";
import { useAppUpdateStore } from "../stores/appUpdate";
import { NEW_DESIGN_VERSION, useChangelogStore } from "../stores/changelog";
import { releaseUrl } from "../utils/changelog";
import { openExternal } from "../utils/openExternal";
import NewDesignNotice from "./NewDesignNotice.vue";
import ReleaseNotes from "./ReleaseNotes.vue";

/**
 * Madoyomi's changelog: the version in use first, the earlier ones below it. It opens from the version
 * (VersionButton) and the notification after an update (NewFeatures), and by itself once after an update from the old
 * design. The update dialog comes first when both want to show.
 */
const changelog = useChangelogStore();
const updates = useAppUpdateStore();

const open = computed({
  get: () => changelog.open && !updates.available && !updates.startError,
  // stays open while it goes back to 0.6.0
  set: (value) => (changelog.open = value || updates.installing),
});

// The focus goes back to the version that was clicked: the dialog has no trigger of its own for Reka to do it
let opener: Element | null = null;
watch(open, (value) => value && (opener = document.activeElement), { flush: "sync" });
function onCloseFocus(event: Event) {
  event.preventDefault();
  if (opener instanceof HTMLElement) opener.focus();
}

/** The focus starts on Close, not on the first link in the notes. */
function onOpenFocus(event: Event) {
  event.preventDefault();
  (event.target as HTMLElement)
    .querySelector<HTMLElement>("[data-action=close-changelog]")
    ?.focus();
}

const url = computed(() => changelog.version && releaseUrl(changelog.version));
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay class="dialog-overlay" />
      <DialogContent
        class="dialog changelog-dialog"
        data-testid="changelog-dialog"
        @open-auto-focus="onOpenFocus"
        @close-auto-focus="onCloseFocus"
      >
        <DialogTitle class="dialog-title">What's new in Madoyomi</DialogTitle>
        <DialogDescription class="dialog-description">
          {{ changelog.updated ? "Madoyomi was updated to" : "You have" }}
          {{ changelog.version }}. The earlier versions are below it.
        </DialogDescription>
        <div class="releases">
          <NewDesignNotice v-if="changelog.newDesign" />
          <section
            v-for="release in changelog.releases"
            :key="release.version"
            :aria-label="`Version ${release.version}`"
            :data-version="release.version"
          >
            <h3>
              {{ release.version }}
              <span v-if="release.version === changelog.version" class="badge">Your version</span>
            </h3>
            <ReleaseNotes
              :notes="release.notes"
              :skip-intro="changelog.newDesign && release.version === NEW_DESIGN_VERSION"
            />
          </section>
        </div>
        <div class="dialog-actions">
          <a
            v-if="url"
            :href="url"
            class="btn"
            data-action="open-release"
            @click.prevent="openExternal(url)"
            >View on GitHub</a
          >
          <DialogClose
            class="btn btn-accent"
            data-action="close-changelog"
            :disabled="updates.installing"
            >Close</DialogClose
          >
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
.changelog-dialog {
  grid-template-rows: auto auto minmax(0, 1fr) auto;
  width: min(680px, calc(100vw - 2 * var(--space-6)));
  height: min(720px, calc(100vh - 2 * var(--space-6)));
}

.releases {
  display: grid;
  align-content: start;
  gap: var(--space-5);
  min-height: 0;
  padding: var(--space-4) 20px;
  overflow: auto;
  border-radius: var(--radius-md);
  background: var(--color-panel);
}

.releases:focus-visible {
  outline-offset: -2px;
}

section {
  display: grid;
  gap: var(--space-3);
}

section[data-version] + section[data-version] {
  padding-top: var(--space-5);
  border-top: 1px solid var(--color-border);
}

h3 {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  margin: 0;
  font-size: var(--font-size-body-large);
  font-weight: var(--font-weight-semibold);
}
</style>
