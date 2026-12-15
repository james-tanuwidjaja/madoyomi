<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { pagePath, pages } from "../pages";

const route = useRoute();

/** Where the current page sits in the guide's order; the welcome page comes before the first. */
const at = computed(() => {
  if (route.name === "home") return -1;
  const i = pages.findIndex((p) => pagePath(p.slug) === route.path);
  return i < 0 ? null : i;
});

const prev = computed(() => {
  const i = at.value;
  if (i === null || i < 0) return null;
  return i === 0
    ? { path: "/", title: "Welcome" }
    : { path: pagePath(pages[i - 1]!.slug), title: pages[i - 1]!.title };
});

const next = computed(() => {
  const i = at.value;
  if (i === null || i + 1 >= pages.length) return null;
  return { path: pagePath(pages[i + 1]!.slug), title: pages[i + 1]!.title };
});
</script>

<template>
  <nav v-if="prev || next" class="prevnext" aria-label="Previous and next page">
    <RouterLink v-if="prev" :to="prev.path" class="pn prev">
      <span class="pn-label">&larr; Previous</span>
      <span class="pn-title">{{ prev.title }}</span>
    </RouterLink>
    <span v-else />
    <RouterLink v-if="next" :to="next.path" class="pn next">
      <span class="pn-label">Next &rarr;</span>
      <span class="pn-title">{{ next.title }}</span>
    </RouterLink>
  </nav>
</template>
