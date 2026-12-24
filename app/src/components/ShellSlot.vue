<script setup lang="ts">
import { computed, inject } from "vue";
import { shellSlotsKey, type ShellSlotName } from "../composables/useShellSlots";

/**
 * A page's search box or actions, shown in the shell's top bar. The page keeps them, with their state; without a shell
 * (a component test) they stay where they are written.
 */
const props = defineProps<{ name: ShellSlotName }>();

const slots = inject(shellSlotsKey, null);
const target = computed(() => slots?.[props.name].value ?? null);
</script>

<template>
  <Teleport :to="target" :disabled="!target">
    <slot />
  </Teleport>
</template>
