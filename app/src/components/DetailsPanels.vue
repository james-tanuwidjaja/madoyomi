<script setup lang="ts">
/**
 * A details page's two panels: what the entry is (the `info` slot, components/EntryHeader.vue), which stays in place,
 * and its episodes, chapters or seasons beside it, which scroll on their own.
 */
defineSlots<{ info(): unknown; default(): unknown }>();
</script>

<template>
  <div class="details">
    <aside class="panel info" aria-label="About"><slot name="info" /></aside>
    <div class="panel list"><slot /></div>
  </div>
</template>

<style scoped>
.details {
  display: flex;
  gap: var(--space-3);
  min-height: 0;
  padding-bottom: 20px;
}

.panel {
  border-radius: var(--radius-lg);
  background: var(--color-panel);
}

.info {
  flex: 0 0 312px;
  overflow-y: auto;
  padding: 20px 18px;
  scrollbar-width: thin;
}

.list {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
  overflow: hidden;
  padding: 18px 12px 0;
  container-type: inline-size;
}

@media (max-width: 1100px) {
  .info {
    flex-basis: 280px;
    padding: var(--space-4) 12px;
  }
}
</style>
