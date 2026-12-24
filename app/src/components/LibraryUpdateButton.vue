<script setup lang="ts">
import { computed } from "vue";
import type { MediaKind } from "../api/types";
import {
  useLibraryCheck,
  useStartLibraryUpdate,
  useStopLibraryUpdate,
} from "../composables/useLibraryUpdates";
import AppIcon from "./AppIcon.vue";
import ErrorNotice from "./ErrorNotice.vue";

/**
 * "Update library", in the top bar on the Library and Updates pages: checks the kind's library for new episodes or
 * chapters (the categories flagged for updates). `run` with a category's id checks only that one, whatever its flag
 * (the Library's menu). While a check runs (of either kind, scheduled too) it shows how far it got and Stop.
 */
const props = defineProps<{ kind: MediaKind }>();

const check = useLibraryCheck();
const start = useStartLibraryUpdate();
const stop = useStopLibraryUpdate();

const running = computed(() => check.data.value?.running === true);
const progress = computed(() => {
  const c = check.data.value;
  return c ? `${c.done.toLocaleString("en-US")} of ${c.total.toLocaleString("en-US")}` : "";
});
const error = computed(() => start.error.value ?? stop.error.value);

function run(categoryId?: number) {
  stop.reset();
  start.mutate({ kind: props.kind, categoryId });
}
defineExpose({ run });
</script>

<template>
  <span class="update" data-testid="library-update">
    <template v-if="running">
      <span class="muted" role="status" data-testid="update-progress"
        >Checking {{ progress }}…</span
      >
      <button
        type="button"
        class="btn"
        data-action="stop-update"
        :disabled="stop.isPending.value"
        @click="stop.mutate()"
      >
        Stop
      </button>
    </template>
    <template v-else>
      <button
        type="button"
        class="btn btn-tonal"
        data-action="update-library"
        :disabled="start.isPending.value || !check.isSuccess.value"
        title="Check the library's sources for new episodes and chapters"
        @click="run()"
      >
        <AppIcon name="refresh" :size="18" />
        Update library
      </button>
    </template>
    <ErrorNotice
      v-if="error"
      class="update-error"
      title="Couldn't start the check"
      :error="error"
    />
  </span>
</template>

<style scoped>
.update {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
}

.update-error {
  position: absolute;
  top: calc(100% + var(--space-2));
  right: 0;
  z-index: 30;
  width: 360px;
  box-shadow: var(--shadow-flyout);
}

.muted {
  color: var(--color-text-secondary);
  white-space: nowrap;
}
</style>
