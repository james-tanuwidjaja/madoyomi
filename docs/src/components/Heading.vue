<script setup lang="ts">
/**
 * A section heading of a guide page: an anchor (`id`, which links and the "On this page" outline use; keep it when the
 * text changes, so old links still land), level 2 or 3, and an optional step number for the getting-started pages.
 * The search index and the link check read `id` and `:level` from the page's source (src/extract.ts): write them as
 * plain attributes.
 */
withDefaults(defineProps<{ id: string; level?: 2 | 3; step?: string }>(), { level: 2 });
</script>

<template>
  <component :is="`h${level}`" :id="id" class="heading" :class="{ 'step-heading': step }">
    <a class="header-anchor" :href="`#${id}`"
      ><span v-if="step" class="step-num" aria-hidden="true">{{ step }}</span
      ><span v-if="step" class="sr-only">Step {{ step }}: </span><slot
    /></a>
  </component>
</template>
