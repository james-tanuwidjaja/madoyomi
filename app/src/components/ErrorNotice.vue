<script setup lang="ts">
import { computed } from "vue";
import { describeError } from "../api/errorText";
import { siteCheckUrl } from "../composables/useSiteCheck";
import SiteCheckControl from "./SiteCheckControl.vue";
import SourceBrowserControl from "./SourceBrowserControl.vue";

/**
 * A failed request: what went wrong in plain words, the backend's error code and message, and a retry. The "Try
 * again" button shows only when the parent listens for `retry` (a form's error has nothing to retry by itself). A
 * source that needs the hidden browser also gets its download here, and one behind a Cloudflare check "Open the site";
 * the request is made again once the browser is there or the check is passed.
 */
const props = defineProps<{ error: unknown; title?: string; onRetry?: () => void }>();

const info = computed(() => describeError(props.error));
</script>

<template>
  <div class="error-notice" role="alert">
    <p class="title">{{ title ?? "Couldn't load this" }}</p>
    <p v-if="info.hint" class="hint">{{ info.hint }}</p>
    <p class="message">
      <code v-if="info.code" class="code">{{ info.code }}</code> {{ info.message }}
    </p>
    <SourceBrowserControl v-if="info.code === 'BROWSER_NEEDED'" @ready="props.onRetry?.()" />
    <SiteCheckControl v-if="siteCheckUrl(error)" :error="error" @ready="props.onRetry?.()" />
    <button v-if="props.onRetry" type="button" class="btn" @click="props.onRetry()">
      Try again
    </button>
  </div>
</template>

<style scoped>
.error-notice {
  display: grid;
  justify-items: start;
  gap: var(--space-2);
  padding: 14px 18px;
  border-radius: var(--radius-md);
  background: var(--color-danger-surface);
}

p {
  margin: 0;
}

.title {
  font-weight: var(--font-weight-semibold);
}

.message {
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);
  overflow-wrap: anywhere;
}

.code {
  color: var(--color-danger);
}
</style>
