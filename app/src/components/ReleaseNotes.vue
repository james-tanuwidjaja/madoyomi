<script setup lang="ts">
import { computed } from "vue";
import { noteBlocks } from "../utils/changelog";
import { openExternal } from "../utils/openExternal";

/**
 * A version's notes (CHANGELOG.md's section, or the update feed's) as paragraphs and lists. Links open in the browser.
 * `skipIntro` leaves out the paragraphs before the first list.
 */
const props = defineProps<{ notes: string; skipIntro?: boolean }>();

const TAGS = { text: "span", bold: "strong", code: "code", link: "a" } as const;
const blocks = computed(() => {
  const all = noteBlocks(props.notes);
  return props.skipIntro ? all.slice(all.findIndex((b) => b.kind !== "text")) : all;
});
</script>

<template>
  <div class="release-notes">
    <component
      :is="block.kind === 'list' ? 'ul' : block.kind === 'heading' ? 'h4' : 'p'"
      v-for="(block, i) in blocks"
      :key="i"
    >
      <component
        :is="block.kind === 'list' ? 'li' : 'span'"
        v-for="(item, j) in block.items"
        :key="j"
      >
        <template v-for="(part, k) in item" :key="k">
          <a v-if="part.href" :href="part.href" @click.prevent="openExternal(part.href)">{{
            part.text
          }}</a>
          <component :is="TAGS[part.kind]" v-else>{{ part.text }}</component>
        </template>
      </component>
    </component>
  </div>
</template>

<style scoped>
.release-notes {
  display: grid;
  gap: var(--space-3);
  overflow-wrap: anywhere;
}

p,
h4,
ul {
  margin: 0;
}

p {
  white-space: pre-line;
}

h4 {
  font-size: var(--font-size-body);
  font-weight: var(--font-weight-semibold);
}

ul {
  display: grid;
  gap: var(--space-2);
  padding-left: 20px;
}

li::marker {
  color: var(--color-text-tertiary);
}
</style>
