<script setup lang="ts">
import { computed, ref } from "vue";
import { useAppUpdateStore } from "../stores/appUpdate";
import { NEW_DESIGN_URL, OLD_VERSION, useChangelogStore } from "../stores/changelog";
import { releaseUrl } from "../utils/changelog";
import { openExternal } from "../utils/openExternal";
import UpdateProgress from "./UpdateProgress.vue";

/**
 * Only in 1.0.0, for people who updated to it from the old design: what changed, a link to see it on the user guide's
 * site, and the way back to 0.6.0, which asks first.
 */
const updates = useAppUpdateStore();
const changelog = useChangelogStore();
const asking = ref(false);
/** Only an installed copy (setup.exe) can go back by itself; any other one gets the download page. */
const canGoBack = computed(() => updates.settings?.install === "nsis");

async function goBack() {
  if (!canGoBack.value) return openExternal(releaseUrl(OLD_VERSION));
  // 0.6.0 doesn't know the marks, so without this a later update to 1.0.0 would open no What's new
  changelog.forget();
  await updates.goBack();
  // still here: it failed
  changelog.remember();
}
</script>

<template>
  <section class="notice" aria-label="The new design" data-testid="new-design">
    <template v-if="!asking">
      <h3>Madoyomi has a new design</h3>
      <p>
        The whole app looks different from {{ OLD_VERSION }}, and some things have moved. The user
        guide shows the new design and where to find everything.
      </p>
      <p>
        All new versions will build on this design. If you prefer the old one, you can go back to
        {{ OLD_VERSION }}, but it won't get new features or fixes.
      </p>
      <div class="actions">
        <a
          class="btn btn-accent"
          :href="NEW_DESIGN_URL"
          data-action="see-new-design"
          @click.prevent="openExternal(NEW_DESIGN_URL)"
          >See the new design</a
        >
        <button type="button" class="btn" data-action="ask-go-back" @click="asking = true">
          Go back to {{ OLD_VERSION }}&hellip;
        </button>
      </div>
    </template>
    <template v-else>
      <h3>Go back to {{ OLD_VERSION }}?</h3>
      <p>
        <template v-if="canGoBack">
          Madoyomi downloads {{ OLD_VERSION }}, closes, and opens again with the old design.
        </template>
        <template v-else>
          Download {{ OLD_VERSION }} from its release page, then close Madoyomi and install it.
        </template>
        Your library, history, downloads and settings stay as they are. Your own colour themes and
        keyboard shortcuts are kept too, but {{ OLD_VERSION }} can't use them.
      </p>
      <p>
        {{ OLD_VERSION }} won't get new features or fixes. To come back to the new design, use
        Settings &rarr; General &rarr; Check now.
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
          <button type="button" class="btn btn-accent" data-action="go-back" @click="goBack">
            {{ canGoBack ? `Go back to ${OLD_VERSION}` : "Open the release page" }}
          </button>
          <button type="button" class="btn" data-action="keep-new-design" @click="asking = false">
            Keep the new design
          </button>
        </template>
      </div>
    </template>
  </section>
</template>

<style scoped>
.notice {
  display: grid;
  gap: var(--space-3);
  padding: 20px;
  border-radius: var(--radius-md);
  background: var(--color-accent-soft);
}

h3,
p {
  margin: 0;
}

h3 {
  font-size: var(--font-size-body-large);
  font-weight: var(--font-weight-semibold);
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
