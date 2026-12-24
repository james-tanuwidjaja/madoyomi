<script setup lang="ts">
import { useSiteCheck } from "../composables/useSiteCheck";

/**
 * On an error a site's Cloudflare check caused (ErrorNotice): "Open the site" shows it in a window, where the user
 * passes the check. `ready` fires once the backend has it, so the failed request can be made again.
 */
const props = defineProps<{ error: unknown }>();
const emit = defineEmits<{ ready: [] }>();

const { available, host, opening, closed, refused, problem, open } = useSiteCheck(
  () => props.error,
);

async function start() {
  if (await open()) emit("ready");
}
</script>

<template>
  <div v-if="available" class="site-check" data-testid="site-check">
    <p v-if="problem" class="note danger" role="alert" data-testid="site-check-problem">
      The check couldn't be used: {{ problem }}
    </p>
    <p v-else-if="opening" class="note" role="status" data-testid="site-check-waiting">
      Pass the check in the window that opened. It closes by itself.
    </p>
    <p v-else-if="closed" class="note" role="status" data-testid="site-check-closed">
      The window was closed before the check was passed.
    </p>
    <p v-else-if="refused" class="note" data-testid="site-check-refused">
      You passed the check a moment ago, but {{ host }} still refuses Madoyomi. This source may not
      work here.
    </p>
    <button type="button" class="btn" data-action="open-site" :disabled="opening" @click="start">
      Open the site
    </button>
  </div>
</template>

<style scoped>
.site-check {
  display: grid;
  justify-items: start;
  gap: var(--space-2);
}

.note {
  margin: 0;
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);
  overflow-wrap: anywhere;
}

.note.danger {
  color: var(--color-danger);
}
</style>
