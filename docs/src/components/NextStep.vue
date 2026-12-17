<script setup lang="ts">
import { computed } from "vue";
import { RouterLink } from "vue-router";
import { pageAt } from "../pages";

/** "Next:" at the end of a page: a card to the page to read next (`to`), with why in its text. */
const props = defineProps<{ to: string }>();

const page = computed(() => pageAt(props.to));
</script>

<template>
  <RouterLink :to="to" class="next-step">
    <span class="next-label">Next &rarr;</span>
    <span class="next-title">{{ page?.title ?? to }}</span>
    <span class="next-text"><slot /></span>
  </RouterLink>
</template>
