<script setup lang="ts">
import { ref } from "vue";
import AppIcon from "./AppIcon.vue";

/** A menu's item that removes something: the first click asks, and only the second one does it. */
defineProps<{ label: string; ask: string }>();
const emit = defineEmits<{ confirm: [] }>();
const asked = ref(false);

function onClick(event: MouseEvent) {
  if (asked.value) return emit("confirm");
  // the menu closes on a click that reaches it
  event.stopPropagation();
  asked.value = true;
}
</script>

<template>
  <button type="button" class="menu-item danger" @click="onClick">
    <AppIcon name="trash" :size="18" />
    <span aria-live="polite">{{ asked ? ask : label }}</span>
  </button>
</template>
