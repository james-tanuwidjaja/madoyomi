<script setup lang="ts">
import {
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogRoot,
  AlertDialogTitle,
} from "reka-ui";

/**
 * A question about something Madoyomi advises against: what it is about (the default slot), why not to (`why`, in the
 * warning box, in words anyone understands), and two buttons. The safe one is highlighted and has the focus, so Enter
 * takes it; the other is tagged "Not recommended", but it is the user's choice. Escape changes nothing.
 */
defineProps<{
  title: string;
  description?: string;
  /** The warning box's heading. */
  whyTitle: string;
  safeLabel: string;
  riskyLabel: string;
  riskyDisabled?: boolean;
}>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ safe: []; risky: [] }>();

function risky() {
  open.value = false;
  emit("risky");
}
</script>

<template>
  <AlertDialogRoot v-model:open="open">
    <AlertDialogPortal>
      <AlertDialogOverlay class="dialog-overlay risk-overlay" />
      <AlertDialogContent class="dialog risk-dialog" data-testid="risk-dialog">
        <AlertDialogTitle class="dialog-title">{{ title }}</AlertDialogTitle>
        <AlertDialogDescription v-if="description" class="dialog-description">
          {{ description }}
        </AlertDialogDescription>
        <slot />
        <div class="callout warn why" role="note" data-testid="risk-why">
          <p class="why-title">{{ whyTitle }}</p>
          <slot name="why" />
        </div>
        <slot name="after" />
        <div class="dialog-actions">
          <button
            type="button"
            class="btn"
            data-action="risky"
            :disabled="riskyDisabled"
            @click="risky"
          >
            {{ riskyLabel }}
            <span class="tag" title="Madoyomi doesn't recommend this">Not recommended</span>
          </button>
          <AlertDialogCancel class="btn btn-accent" data-action="safe" @click="emit('safe')">
            {{ safeLabel }}
          </AlertDialogCancel>
        </div>
      </AlertDialogContent>
    </AlertDialogPortal>
  </AlertDialogRoot>
</template>

<style scoped>
/* it can open over a side panel or another dialog (z-index 51) */
.risk-overlay {
  z-index: 60;
}

.risk-dialog {
  z-index: 61;
}

.why {
  display: grid;
  gap: var(--space-2);
}

.why :deep(p) {
  margin: 0;
}

.why-title {
  color: var(--color-warning);
  font-weight: var(--font-weight-semibold);
}

.tag {
  color: var(--color-warning);
  font-size: var(--font-size-caption);
}
</style>
