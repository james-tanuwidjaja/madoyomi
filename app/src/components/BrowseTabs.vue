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

<style scoped>
.tab-list {
  display: flex;
  gap: var(--space-1);
  border-bottom: 1px solid var(--color-border);
}

.tab {
  position: relative;
  display: inline-flex;
  align-items: center;
  min-height: var(--control-height);
  padding: 0 var(--space-3);
  color: var(--color-text-secondary);
  text-decoration: none;
}

.tab:hover {
  color: var(--color-text);
}

.tab[data-state="active"] {
  color: var(--color-text);
  font-weight: var(--font-weight-semibold);
}

.tab[data-state="active"]::after {
  position: absolute;
  right: var(--space-3);
  bottom: -1px;
  left: var(--space-3);
  height: 3px;
  border-radius: 2px;
  background: var(--color-accent);
  content: "";
}
</style>
