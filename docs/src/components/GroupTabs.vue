<script setup lang="ts">
import { RouterLink } from "vue-router";
import type { PageGroup } from "../pages";

/** The pages of the open page's group, under its banner: numbered steps for Get started. */
defineProps<{ group: PageGroup }>();
</script>

<template>
  <nav class="tabs" :class="{ steps: group.numbered }" :aria-label="group.title">
    <RouterLink
      v-for="(p, i) in group.pages"
      :key="p.path"
      :to="p.path"
      class="tab"
      active-class="current"
      >{{ group.numbered ? `${i + 1}. ` : "" }}{{ p.nav ?? p.title }}</RouterLink
    >
  </nav>
</template>
