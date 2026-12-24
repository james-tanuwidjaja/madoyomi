<script setup lang="ts">
import { computed } from "vue";
import { useAppUpdateStore } from "../stores/appUpdate";

/** What an install of the app is doing (the update dialog's, or going back to 0.6.0); nothing while there is none. */
const updates = useAppUpdateStore();

const percent = computed(() => {
  const p = updates.progress;
  if (p?.phase !== "downloading" || !p.total) return null;
  return Math.min(100, Math.round((p.downloaded / p.total) * 100));
});

const progressText = computed(() => {
  const p = updates.progress;
  if (!updates.installing) return null;
  if (!p) return "Starting the download\u2026";
  if (p.phase === "downloading") {
    const mb = (n: number) => (n / 1024 / 1024).toFixed(1);
    return p.total
      ? `Downloading: ${mb(p.downloaded)} of ${mb(p.total)} MB`
      : `Downloading: ${mb(p.downloaded)} MB`;
  }
  if (p.phase === "stopping") return "Stopping the backend and the player\u2026";
  return "Starting the installer. Madoyomi closes and opens again when it's done.";
});
</script>

<template>
  <div v-if="updates.installing" class="progress" data-testid="app-update-progress">
    <progress v-if="percent !== null" max="100" :value="percent" />
    <progress v-else />
    <span>{{ progressText }}</span>
  </div>
</template>

<style scoped>
.progress {
  display: grid;
  gap: var(--space-2);
}

.progress progress {
  width: 100%;
}
</style>
