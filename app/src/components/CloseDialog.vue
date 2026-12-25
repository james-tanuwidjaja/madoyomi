<script setup lang="ts">
import { computed } from "vue";
import {
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from "reka-ui";
import { useBackgroundStore } from "../stores/background";

/**
 * The question at the first close of the window: quit, or keep running in the background. Quit is the default (the
 * user's decision). The answer is kept, so it says where to change it. Esc keeps the window open, and the next close
 * asks again.
 */
const background = useBackgroundStore();

const open = computed({
  get: () => background.asking,
  set: (value) => {
    if (!value && background.asking) void background.answer("cancel");
  },
});

function onOpenFocus(event: Event) {
  event.preventDefault();
  (event.target as HTMLElement).querySelector<HTMLElement>("[data-action=close-quit]")?.focus();
}
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay class="dialog-overlay close-overlay" />
      <DialogContent
        class="dialog close-dialog"
        data-testid="close-dialog"
        @open-auto-focus="onOpenFocus"
      >
        <DialogTitle class="dialog-title">Quit Madoyomi?</DialogTitle>
        <DialogDescription class="dialog-description">
          Madoyomi can also keep running in the background, in the system tray by the clock, so
          downloads and checks for new episodes and chapters go on.
        </DialogDescription>
        <p class="later">
          It remembers what you choose. You can change it later in
          <strong>Settings &rarr; General &rarr; Keep running in the background</strong>.
        </p>
        <div class="dialog-actions">
          <button
            type="button"
            class="btn"
            data-action="close-background"
            @click="background.answer('background')"
          >
            Keep running in the background
          </button>
          <button
            type="button"
            class="btn btn-accent"
            data-action="close-quit"
            @click="background.answer('quit')"
          >
            Quit
          </button>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
.later {
  margin: 0;
}
</style>

<style>
/* above everything, the crash dialog (z-index 1002) too: the user is closing the window */
.dialog-overlay.close-overlay {
  z-index: 1003;
}

.dialog.close-dialog {
  z-index: 1004;
}
</style>
