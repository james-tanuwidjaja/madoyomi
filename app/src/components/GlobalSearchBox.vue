<script setup lang="ts">
import { ref, watch } from "vue";
import { useRouter } from "vue-router";
import type { MediaKind } from "../api/types";

/**
 * The box that searches all of a kind's sources: at the top of Browse and of the results page (GlobalSearchView).
 * Enter opens `/browse/search?q=...` with the trimmed text; an empty box does nothing. `query`: the search shown
 * (the results page's), which the box follows.
 */
const props = defineProps<{ kind: MediaKind; query?: string }>();

const router = useRouter();
const typed = ref(props.query ?? "");
watch(
  () => props.query,
  (q) => (typed.value = q ?? ""),
);

function submit() {
  const q = typed.value.trim();
  if (!q) return;
  void router.push({ name: "global-search", query: { q } });
}
</script>

<template>
  <form class="global-search" role="search" @submit.prevent="submit">
    <input
      v-model="typed"
      class="field pill"
      type="search"
      spellcheck="false"
      :placeholder="`Search all ${kind} sources`"
      :aria-label="`Search all ${kind} sources`"
      data-testid="global-search-input"
    />
  </form>
</template>

<style scoped>
.global-search {
  display: flex;
  width: 100%;
  max-width: 440px;
}

.global-search .field {
  flex: 1;
}
</style>
