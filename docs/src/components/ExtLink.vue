<script setup lang="ts">
/** A link off the site, in a new tab. The link check keeps `href` on its allowlist. */
defineProps<{ href: string }>();
</script>

<template>
  <a :href="href" target="_blank" rel="noopener"><slot /></a>
</template>
