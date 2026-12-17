<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { outlineOf } from "../search";

/** "On this page": the page's sections (from the search index), the one in view marked. Wide windows only. */
const route = useRoute();
const items = computed(() => outlineOf(route.path));
const current = ref<string | null>(null);

const anchor = (path: string) => path.slice(path.indexOf("#") + 1);

function update() {
  let last: string | null = null;
  for (const item of items.value) {
    const el = document.getElementById(anchor(item.path));
    if (el && el.getBoundingClientRect().top < 120) last = item.path;
  }
  current.value = last ?? items.value[0]?.path ?? null;
}

onMounted(() => {
  window.addEventListener("scroll", update, { passive: true });
  update();
});
onBeforeUnmount(() => window.removeEventListener("scroll", update));
watch(
  () => route.path,
  () => void nextTick(() => setTimeout(update, 50)),
);
</script>

<template>
  <nav v-if="items.length > 1" class="toc" aria-label="On this page">
    <p class="toc-title">On this page</p>
    <ul>
      <li v-for="item in items" :key="item.path" :class="`toc-l${item.level}`">
        <a :href="`#${anchor(item.path)}`" :class="{ current: current === item.path }">
          {{ item.heading }}
        </a>
      </li>
    </ul>
  </nav>
</template>
