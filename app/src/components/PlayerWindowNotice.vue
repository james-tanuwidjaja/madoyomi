<script setup lang="ts">
import { onBeforeUnmount, watch } from "vue";
import { useInAppPlayerStore } from "../stores/inAppPlayer";

/**
 * Why an episode plays in a separate mpv window although Settings → Player asks for the Madoyomi window (no video
 * window here, or mpv couldn't show its picture in it). App-wide, as the episode may start from any page; it goes
 * after a while, or with Dismiss. The setting stays as it is.
 */
const inAppPlayer = useInAppPlayerStore();
let timer: ReturnType<typeof setTimeout> | null = null;

watch(
  () => inAppPlayer.notice,
  (notice) => {
    if (timer) clearTimeout(timer);
    timer = notice ? setTimeout(() => (inAppPlayer.notice = null), 15_000) : null;
  },
);
onBeforeUnmount(() => {
  if (timer) clearTimeout(timer);
});
</script>

<template>
  <div
    v-if="inAppPlayer.notice"
    class="notice-toast"
    role="status"
    data-testid="player-window-notice"
  >
    <span>{{ inAppPlayer.notice }}</span>
    <button
      type="button"
      class="btn"
      data-action="dismiss-window-notice"
      @click="inAppPlayer.notice = null"
    >
      Dismiss
    </button>
  </div>
</template>

<style scoped>
.notice-toast {
  position: fixed;
  top: var(--space-5);
  left: 50%;
  z-index: 80;
  display: flex;
  align-items: center;
  gap: var(--space-4);
  max-width: min(640px, calc(100vw - 2 * var(--space-5)));
  padding: var(--space-3) var(--space-3) var(--space-3) 20px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface-raised);
  box-shadow: var(--shadow-flyout);
  transform: translateX(-50%);
}
</style>
