<script setup lang="ts">
import { computed, watch } from "vue";
import { describeError } from "../api/errorText";
import { useSetSourceBrowser, useSourceBrowser } from "../composables/useSourceBrowser";

/**
 * The hidden browser's state with its button: Download, the progress with Cancel, or Download again after a failure.
 * On the error of a source that needs it (ErrorNotice) and in Settings, Sources, where `manage` also offers to turn it
 * off. `ready` fires when a download seen here finishes, so the failed request can be made again.
 */
const props = defineProps<{ manage?: boolean }>();
const emit = defineEmits<{ ready: [] }>();

const browser = useSourceBrowser();
const change = useSetSourceBrowser();

const state = computed(() => browser.data.value?.state ?? null);
const percent = computed(() => browser.data.value?.percent ?? null);
const problem = computed(() => {
  const failed = change.error.value ?? browser.error.value;
  if (failed) return describeError(failed).message;
  return state.value === "FAILED" ? browser.data.value?.error : null;
});

// Settings gives the size beside the button
const downloadLabel = computed(() => {
  if (state.value === "FAILED") return "Download again";
  return props.manage ? "Download" : "Download the browser (268 MB)";
});

watch(state, (now, before) => {
  if (now === "READY" && before === "DOWNLOADING") emit("ready");
});
</script>

<template>
  <div class="source-browser" data-testid="source-browser">
    <p v-if="problem" class="note danger" role="alert" data-testid="source-browser-problem">
      The hidden browser couldn't be set up: {{ problem }}
    </p>
    <template v-if="state === 'DOWNLOADING'">
      <div class="line">
        <progress
          v-if="percent !== null && percent < 100"
          max="100"
          :value="percent"
          aria-label="Downloading the hidden browser"
        />
        <progress v-else aria-label="Setting up the hidden browser" />
        <button
          type="button"
          class="btn"
          data-action="cancel-source-browser"
          :disabled="change.isPending.value"
          @click="change.mutate(false)"
        >
          Cancel
        </button>
      </div>
      <span class="note" data-testid="source-browser-progress">
        <template v-if="percent === null">Starting the download&hellip;</template>
        <template v-else-if="percent < 100">Downloading: {{ percent }}% of 268 MB</template>
        <template v-else>Unpacking&hellip;</template>
      </span>
    </template>
    <button
      v-else-if="state === 'OFF' || state === 'FAILED'"
      type="button"
      class="btn"
      data-action="download-source-browser"
      :disabled="change.isPending.value"
      @click="change.mutate(true)"
    >
      {{ downloadLabel }}
    </button>
    <button
      v-if="props.manage && (state === 'READY' || state === 'FAILED')"
      type="button"
      class="btn"
      data-action="remove-source-browser"
      :disabled="change.isPending.value"
      @click="change.mutate(false)"
    >
      Turn off and delete
    </button>
  </div>
</template>

<style scoped>
.source-browser {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.line {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.line progress {
  width: 200px;
}

.note {
  margin: 0;
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);
  overflow-wrap: anywhere;
}

.note.danger {
  flex-basis: 100%;
  color: var(--color-danger);
}
</style>
