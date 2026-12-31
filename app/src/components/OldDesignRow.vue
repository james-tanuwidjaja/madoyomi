<script setup lang="ts">
import { ref } from "vue";
import {
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
} from "reka-ui";
import { useAppUpdateStore } from "../stores/appUpdate";
import { DESIGN_FEEDBACK_URL, OLD_VERSION } from "../stores/changelog";
import { openExternal } from "../utils/openExternal";
import GoBackQuestion from "./GoBackQuestion.vue";
import NewBadge from "./NewBadge.vue";

/** Settings, General: the way back to the old design, in every version, and where to say what's wrong with the new one. */
const updates = useAppUpdateStore();
const open = ref(false);

function setOpen(value: boolean) {
  // stays open while it goes back
  open.value = value || updates.installing;
}
</script>

<template>
  <div class="row" data-testid="old-design-row">
    <div class="text">
      <span>New design<NewBadge feature="old-design" /></span>
      <span class="summary">
        Don't like it? Tell us why on GitHub, or go back to {{ OLD_VERSION }}, the last version with
        the old design. It won't get new features or fixes, not even security fixes.
      </span>
    </div>
    <div class="buttons">
      <a
        class="btn"
        :href="DESIGN_FEEDBACK_URL"
        data-action="design-feedback"
        @click.prevent="openExternal(DESIGN_FEEDBACK_URL)"
        >Tell us why</a
      >
      <DialogRoot :open="open" @update:open="setOpen">
        <DialogTrigger class="btn" data-action="ask-go-back">
          Go back to {{ OLD_VERSION }}&hellip;
        </DialogTrigger>
        <DialogPortal>
          <DialogOverlay class="dialog-overlay" />
          <DialogContent class="dialog" data-testid="go-back-dialog">
            <DialogTitle class="dialog-title">Go back to {{ OLD_VERSION }}?</DialogTitle>
            <DialogDescription class="dialog-description">
              It's the last version with the old design.
            </DialogDescription>
            <GoBackQuestion @keep="open = false" />
          </DialogContent>
        </DialogPortal>
      </DialogRoot>
    </div>
  </div>
</template>

<style scoped>
.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 18px 24px;
}

.text {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.text > span:first-child {
  font-weight: var(--font-weight-semibold);
}

.summary {
  color: var(--color-text-tertiary);
  font-size: 13px;
}

.buttons {
  display: flex;
  flex: none;
  gap: var(--space-2);
  white-space: nowrap;
}
</style>
