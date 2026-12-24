<script setup lang="ts">
import { ref } from "vue";
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";
import AppIcon, { type IconName } from "./AppIcon.vue";

/**
 * A round icon button that opens a small menu: `.menu-item` buttons, links or checkbox labels in the slot. A click on
 * a button or a link closes it; checkboxes leave it open. The arrow keys move between the items. `marked` puts a dot on
 * the button (a filter is on). Attributes go to the button.
 */
defineOptions({ inheritAttrs: false });
withDefaults(
  defineProps<{ icon: IconName; label: string; marked?: boolean; variant?: "plain" | "soft" }>(),
  { variant: "plain" },
);

const open = ref(false);

function onClick(event: MouseEvent) {
  if ((event.target as Element | null)?.closest("button, a")) open.value = false;
}

/** The button gets the focus back, unless an item opened something that has it now (a dialog's text field). */
function onCloseFocus(event: Event) {
  const active = document.activeElement;
  if (active && active !== document.body) event.preventDefault();
}

function onKeydown(event: KeyboardEvent) {
  const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
  if (!step) return;
  event.preventDefault();
  const items = [
    ...(event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>(
      "button:not(:disabled), a, input:not(:disabled)",
    ),
  ];
  const at = items.indexOf(document.activeElement as HTMLElement);
  items[(at + step + items.length) % items.length]?.focus();
}
</script>

<template>
  <PopoverRoot v-model:open="open">
    <PopoverTrigger
      class="btn btn-icon trigger"
      :class="{ 'btn-plain': variant === 'plain' }"
      :aria-label="label"
      :title="label"
      v-bind="$attrs"
    >
      <AppIcon :name="icon" />
      <span v-if="marked" class="dot" aria-hidden="true" />
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent
        class="flyout menu"
        align="end"
        :side-offset="6"
        :aria-label="label"
        @click="onClick"
        @keydown="onKeydown"
        @close-auto-focus="onCloseFocus"
      >
        <slot />
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>

<style scoped>
.trigger {
  position: relative;
}

.trigger[data-state="open"] {
  background: var(--color-selected);
  color: var(--color-text);
}

.dot {
  position: absolute;
  top: 7px;
  right: 7px;
  width: 9px;
  height: 9px;
  border: 2px solid var(--color-surface);
  border-radius: 50%;
  background: var(--color-accent);
  box-sizing: content-box;
}
</style>
