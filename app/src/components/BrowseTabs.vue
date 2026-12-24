<script setup lang="ts">
import { RouterLink } from "vue-router";

/** Browse's two pages: the sources, and Migrate (library titles by source, to move them to another one). */
defineProps<{ current: "sources" | "migrate" }>();
</script>

<template>
  <nav class="tab-list" aria-label="Browse">
    <RouterLink
      to="/browse"
      class="tab"
      data-tab="sources"
      :data-state="current === 'sources' ? 'active' : undefined"
      :aria-current="current === 'sources' ? 'page' : undefined"
    >
      Sources
    </RouterLink>
    <RouterLink
      to="/browse/migrate"
      class="tab"
      data-tab="migrate"
      :data-state="current === 'migrate' ? 'active' : undefined"
      :aria-current="current === 'migrate' ? 'page' : undefined"
    >
      Migrate
    </RouterLink>
  </nav>
</template>
