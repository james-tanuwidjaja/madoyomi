<script setup lang="ts">
import { computed } from "vue";
import sizes from "virtual:shot-sizes";

/**
 * A screenshot from public/screenshots/: `src` is /screenshots/NAME.png (the link check makes sure the file exists),
 * with its size from the PNG, so the page doesn't move while it loads. `caption` shows under it; `eager` loads it at
 * once (above the fold).
 */
const props = defineProps<{ src: string; alt: string; caption?: string; eager?: boolean }>();

const url = computed(() => import.meta.env.BASE_URL + props.src.replace(/^\//, ""));
const size = computed(() => sizes[props.src.replace(/^\/screenshots\//, "")]);
</script>

<template>
  <figure class="shot">
    <img
      :src="url"
      :alt="alt"
      :width="size?.[0]"
      :height="size?.[1]"
      :loading="eager ? 'eager' : 'lazy'"
    />
    <figcaption v-if="caption">{{ caption }}</figcaption>
  </figure>
</template>
