<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { RouterLink, RouterView, useRoute, useRouter } from "vue-router";
import GroupTabs from "./components/GroupTabs.vue";
import GuideSearch from "./components/GuideSearch.vue";
import SideNav from "./components/SideNav.vue";
import PrevNext from "./components/PrevNext.vue";
import OnThisPage from "./components/OnThisPage.vue";
import SiteFooter from "./components/SiteFooter.vue";
import { editUrl, groupOf, LATEST_RELEASE, notFound, pageAt, REPO } from "./pages";
import { nextTheme, theme } from "./theme";

const route = useRoute();
const router = useRouter();
const menuOpen = ref(false);

watch(
  () => route.fullPath,
  () => (menuOpen.value = false),
);

/** The landing page has its own banner and no "On this page". */
const isHome = computed(() => route.meta.layout === "home");
const page = computed(() => pageAt(route.path));
const group = computed(() => groupOf(route.path));
/** Every page's <h1>, in its banner, comes from pages.ts. */
const title = computed(() => page.value?.title ?? notFound.title);

/** The top bar's section of the page: Get started's group, the FAQ, the Roadmap, the Changelog, or the rest of the guide. */
const section = computed(() => {
  const path = route.path;
  if (path === "/guide/faq") return "faq";
  if (path === "/roadmap") return "roadmap";
  if (path === "/changelog") return "changelog";
  if (group.value?.title === "Get started") return "start";
  return path === "/guide" || path.startsWith("/guide/") ? "guide" : null;
});

const themeLabel = computed(
  () => ({ system: "Theme: system", dark: "Theme: dark", light: "Theme: light" })[theme.value],
);

/** Links inside a markdown page (plain <a>) navigate in the app instead of reloading. */
function onContentClick(e: MouseEvent) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
    return;
  const a = (e.target as HTMLElement).closest("a");
  if (!a || a.target || a.origin !== location.origin) return;
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  if (!a.pathname.startsWith(`${base}/`) && a.pathname !== base) return;
  if (a.pathname === location.pathname && a.hash) return; // same page: the browser scrolls
  e.preventDefault();
  void router.push(a.pathname.slice(base.length) + a.search + a.hash);
}
</script>

<template>
  <a class="skip" href="#content">Skip to the content</a>
  <header class="topbar">
    <button
      type="button"
      class="icon-btn menu-btn"
      :aria-expanded="menuOpen"
      aria-controls="sidebar"
      aria-label="Menu"
      @click="menuOpen = !menuOpen"
    >
      &#9776;
    </button>
    <RouterLink to="/" class="brand">Madoyomi</RouterLink>
    <nav class="topnav" aria-label="Sections">
      <RouterLink to="/guide/install" :class="{ current: section === 'start' }"
        >Get started</RouterLink
      >
      <RouterLink to="/guide" :class="{ current: section === 'guide' }">Guide</RouterLink>
      <RouterLink to="/guide/faq" :class="{ current: section === 'faq' }">FAQ</RouterLink>
      <RouterLink to="/roadmap" :class="{ current: section === 'roadmap' }">Roadmap</RouterLink>
      <RouterLink to="/changelog" :class="{ current: section === 'changelog' }"
        >Changelog</RouterLink
      >
    </nav>
    <GuideSearch class="top-search" />
    <a class="btn primary download-btn" :href="LATEST_RELEASE" target="_blank" rel="noopener"
      >Download</a
    >
    <button
      type="button"
      class="icon-btn"
      :title="themeLabel"
      :aria-label="themeLabel"
      @click="nextTheme"
    >
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <g
          v-if="theme === 'light'"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
        >
          <circle cx="12" cy="12" r="4" />
          <path
            d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
          />
        </g>
        <path
          v-else-if="theme === 'dark'"
          fill="currentColor"
          d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"
        />
        <g v-else>
          <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2" />
          <path fill="currentColor" d="M12 3.5a8.5 8.5 0 0 1 0 17z" />
        </g>
      </svg>
    </button>
    <a
      class="icon-btn"
      :href="REPO"
      target="_blank"
      rel="noopener"
      aria-label="Madoyomi on GitHub"
      title="GitHub"
    >
      <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
        <path
          fill="currentColor"
          d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"
        />
      </svg>
    </a>
  </header>

  <!-- The guide's pages in narrow windows, where the top bar has no room for its links -->
  <aside id="sidebar" class="sidebar" :class="{ open: menuOpen }">
    <SideNav />
  </aside>
  <div v-if="menuOpen" class="scrim" @click="menuOpen = false" />

  <main v-if="isHome" id="content" class="home-main">
    <RouterView />
  </main>
  <main v-else id="content" class="page">
    <header class="banner">
      <p v-if="group" class="eyebrow">{{ group.title }}</p>
      <h1>{{ title }}</h1>
      <p v-if="page" class="banner-text">{{ page.description }}</p>
    </header>
    <GroupTabs v-if="group" :group="group" />
    <div class="content" @click="onContentClick">
      <div class="doc">
        <article class="prose">
          <RouterView :key="route.path" />
        </article>
        <p v-if="page" class="edit-link">
          <a :href="editUrl(page.file)" target="_blank" rel="noopener">Edit this page on GitHub</a>
        </p>
        <PrevNext />
      </div>
      <OnThisPage />
    </div>
  </main>
  <SiteFooter />
</template>
