<script setup lang="ts">
import { computed, onMounted } from "vue";
import { useAppUpdateStore } from "../stores/appUpdate";
import { useBackgroundStore } from "../stores/background";
import { DESIGN_FEEDBACK_URL, OLD_VERSION } from "../stores/changelog";
import { releaseUrl } from "../utils/changelog";
import { openExternal } from "../utils/openExternal";
import UpdateProgress from "./UpdateProgress.vue";

/**
 * What to know before going back to 0.6.0, and the buttons for it: in Settings (OldDesignRow) and in the notice after
 * an update from the old design (NewDesignNotice). `keep` is the answer to stay.
 */
const emit = defineEmits<{ keep: [] }>();
const updates = useAppUpdateStore();
const background = useBackgroundStore();
/** Only an installed copy (setup.exe) can go back by itself; any other one gets the download page. */
const canGoBack = computed(() => updates.settings?.install === "nsis");

onMounted(() => {
  // an earlier try's error, unless only a restart helps
  if (!updates.needsRestart) updates.installError = null;
  if (!background.settings) void background.loadSettings();
});

async function goBack() {
  if (canGoBack.value) await updates.goBack();
  else await openExternal(releaseUrl(OLD_VERSION));
}
</script>

<template>
  <div class="question" data-testid="go-back-question">
    <p>
      <template v-if="canGoBack">
        Madoyomi downloads {{ OLD_VERSION }}, closes, and opens again with the old design.
      </template>
      <template v-else>
        Download {{ OLD_VERSION }} from its release page, then close Madoyomi and install it.
      </template>
      Your library, history, progress and downloads stay as they are.
    </p>
    <div class="callout warn" role="note" data-testid="go-back-security">
      <p class="warning-title">{{ OLD_VERSION }} gets no security fixes.</p>
      <p>
        Problems found since then stay open in it, so a harmful extension, repo or backup can do
        more damage there than in this version. That's why Madoyomi doesn't recommend going back.
      </p>
    </div>
    <p>
      {{ OLD_VERSION }} won't get new features or fixes either. To come back to the new design, use
      Settings &rarr; General &rarr; Check now.
    </p>
    <div>
      <p>Good to know:</p>
      <ul>
        <li v-if="background.settings?.startWithWindows" data-testid="go-back-start-warning">
          <strong>Start with Windows is on.</strong> {{ OLD_VERSION }} can't turn it off, and opens
          its window each time you sign in. If you don't want that, turn it off in Settings &rarr;
          General before you go back.
        </li>
        <li>
          {{ OLD_VERSION }} can't use your own colour themes and keyboard shortcuts, or keep running
          in the background. The themes and shortcuts are there again when you come back.
        </li>
        <li>
          Some settings can be back at their defaults when you come back: the colour theme in use,
          the reader's look and webtoon detection, which local videos are in the library, and
          whether backups include them.
        </li>
      </ul>
    </div>
    <p>
      Is there something you don't like about the new design?
      <a
        :href="DESIGN_FEEDBACK_URL"
        data-action="design-feedback"
        @click.prevent="openExternal(DESIGN_FEEDBACK_URL)"
        >Tell us on GitHub</a
      >, so we can make it better. It opens a new discussion in your browser, and nothing is sent
      until you post it.
    </p>
    <UpdateProgress />
    <p v-if="updates.installError" class="error" role="alert">{{ updates.installError }}</p>
    <div v-if="!updates.installing" class="actions">
      <button
        v-if="updates.needsRestart"
        type="button"
        class="btn btn-accent"
        data-action="restart-app"
        @click="updates.restartApp()"
      >
        Restart Madoyomi
      </button>
      <template v-else>
        <button
          type="button"
          class="btn btn-accent"
          data-action="keep-new-design"
          @click="emit('keep')"
        >
          Keep the new design
        </button>
        <button type="button" class="btn" data-action="go-back" @click="goBack">
          {{ canGoBack ? `Go back to ${OLD_VERSION}` : "Open the release page" }}
          <span class="tag">Not recommended</span>
        </button>
      </template>
    </div>
  </div>
</template>

<style scoped>
.question {
  display: grid;
  gap: var(--space-3);
}

p {
  margin: 0;
}

ul {
  display: grid;
  gap: var(--space-1);
  margin: var(--space-1) 0 0;
  padding-left: 20px;
}

.warning-title {
  margin-bottom: var(--space-1);
  color: var(--color-warning);
  font-weight: var(--font-weight-semibold);
}

.tag {
  color: var(--color-warning);
  font-size: var(--font-size-caption);
}

.error {
  color: var(--color-danger);
  overflow-wrap: anywhere;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-top: var(--space-1);
}
</style>
