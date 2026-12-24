<script setup lang="ts">
import { RouterLink } from "vue-router";
import { groups, LATEST_RELEASE, overview } from "../pages";
import GuideSearch from "./GuideSearch.vue";

/** Every page of the site, opened with the menu button in narrow windows. */
</script>

<template>
  <nav class="sidenav" aria-label="Guide">
    <GuideSearch />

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
