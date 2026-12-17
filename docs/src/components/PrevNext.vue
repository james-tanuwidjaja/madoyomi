<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { overview, pages } from "../pages";

const route = useRoute();

/** The sidebar's order, after the overview (/guide). */
const order = [overview, ...pages];
const at = computed(() => order.findIndex((p) => p.path === route.path));
const prev = computed(() => (at.value > 0 ? order[at.value - 1] : null));
const next = computed(() =>
  at.value >= 0 && at.value + 1 < order.length ? order[at.value + 1] : null,
);
</script>

<template>
  <nav v-if="prev || next" class="prevnext" aria-label="Previous and next page">
    <RouterLink v-if="prev" :to="prev.path" class="pn prev">
      <span class="pn-label">&larr; Previous</span>
      <span class="pn-title">{{ prev.nav ?? prev.title }}</span>
    </RouterLink>
    <span v-else />
    <RouterLink v-if="next" :to="next.path" class="pn next">
      <span class="pn-label">Next &rarr;</span>
      <span class="pn-title">{{ next.nav ?? next.title }}</span>
    </RouterLink>
  </nav>
</template>
