<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { groups, LATEST_RELEASE, overview } from "../pages";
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

    <!-- The top bar's links, for narrow windows where the top bar has no room for them -->
    <div class="nav-top">
      <RouterLink to="/" class="nav-link" exact-active-class="current">Home</RouterLink>
      <a class="nav-link" :href="LATEST_RELEASE" target="_blank" rel="noopener">Download &#8599;</a>
    </div>

    <RouterLink :to="overview.path" class="nav-link" exact-active-class="current">
      Overview
    </RouterLink>
    <section v-for="g in groups" :key="g.title" class="nav-group">
      <h2 class="nav-group-title">{{ g.title }}</h2>
      <component :is="g.numbered ? 'ol' : 'ul'" class="nav-list">
        <li v-for="(p, i) in g.pages" :key="p.path">
          <RouterLink :to="p.path" class="nav-link" active-class="current">
            <span v-if="g.numbered" class="nav-num">{{ i + 1 }}</span>
            {{ p.nav ?? p.title }}
          </RouterLink>
        </li>
      </component>
    </section>
  </nav>
</template>
