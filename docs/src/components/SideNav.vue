<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { pagePath, pages, roadmapPage } from "../pages";
import { search } from "../search";

const router = useRouter();
const query = ref("");
const active = ref(0);
const hits = computed(() => search(query.value));

function open(path: string) {
  query.value = "";
  void router.push(path);
}

function onKey(e: KeyboardEvent) {
  if (!hits.value.length) return;
  if (e.key === "ArrowDown") active.value = (active.value + 1) % hits.value.length;
  else if (e.key === "ArrowUp")
    active.value = (active.value - 1 + hits.value.length) % hits.value.length;
  else if (e.key === "Enter") open(hits.value[active.value]!.path);
  else if (e.key === "Escape") query.value = "";
  else return;
  e.preventDefault();
}
</script>

<template>
  <nav class="sidenav" aria-label="Guide">
    <div class="search">
      <input
        v-model="query"
        type="search"
        class="search-field"
        placeholder="Search the guide"
        aria-label="Search the guide"
        @input="active = 0"
        @keydown="onKey"
      />
      <ol v-if="query.trim()" class="search-results" role="listbox" aria-label="Search results">
        <li v-if="hits.length === 0" class="muted">Nothing found.</li>
        <li v-for="(h, i) in hits" :key="h.path" role="option" :aria-selected="i === active">
          <a
            :href="router.resolve(h.path).href"
            :class="{ active: i === active }"
            @click.prevent="open(h.path)"
          >
            <strong>{{ h.heading ?? h.page }}</strong>
            <span v-if="h.heading" class="hit-page">{{ h.page }}</span>
            <span class="hit-snippet">{{ h.snippet }}</span>
          </a>
        </li>
      </ol>
    </div>
    <RouterLink to="/" class="nav-link home" exact-active-class="current">Welcome</RouterLink>
    <ol class="nav-list">
      <li v-for="(p, i) in pages" :key="p.slug">
        <RouterLink :to="pagePath(p.slug)" class="nav-link" active-class="current">
          <span class="nav-num">{{ i + 1 }}</span>
          {{ p.title }}
        </RouterLink>
      </li>
    </ol>
    <RouterLink :to="roadmapPage.path" class="nav-link extra" active-class="current">
      {{ roadmapPage.title }}
    </RouterLink>
  </nav>
</template>
