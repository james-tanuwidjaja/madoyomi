<script setup lang="ts">
/** A tip, note or warning set apart from the text, with an optional title in bold. */
withDefaults(defineProps<{ type?: "note" | "tip" | "warning"; title?: string }>(), {
  type: "note",
});

const LABEL = { note: "Note", tip: "Tip", warning: "Warning" } as const;
</script>

<template>
  <aside class="callout" :class="type" :aria-label="title ?? LABEL[type]">
    <p v-if="title" class="callout-title">{{ title }}</p>
    <slot />
  </aside>
</template>
