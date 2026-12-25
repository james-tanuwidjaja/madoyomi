<script setup lang="ts">
/**
 * Marks what is on main but not in a version people can download yet: in a <Heading> after its text, or after a
 * sentence. A release takes the tags out: the link check (tools/check-docs-links.mjs) refuses them while CHANGELOG.md's
 * Unreleased is empty.
 */
</script>

<template>
  <span class="unreleased" title="Not in a version you can download yet">Unreleased</span>
</template>
