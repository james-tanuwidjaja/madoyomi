<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { RouterLink, RouterView, useRoute, useRouter } from "vue-router";
import SideNav from "./components/SideNav.vue";
import PrevNext from "./components/PrevNext.vue";
import { nextTheme, theme } from "./theme";

const REPO = "https://github.com/james-tanuwidjaja/madoyomi";
const version = __APP_VERSION__;
const year = new Date().getFullYear();

const route = useRoute();
const router = useRouter();
const menuOpen = ref(false);

watch(
  () => route.fullPath,
  () => (menuOpen.value = false),
);

const themeLabel = computed(
  () => ({ system: "Theme: system", dark: "Theme: dark", light: "Theme: light" })[theme.value],
);

/** Links inside a guide page (plain <a>, rendered from markdown) navigate in the app instead of reloading. */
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
    <RouterLink to="/" class="brand">Madoyomi <span>user guide</span></RouterLink>
    <span class="version" title="The latest version this guide describes">v{{ version }}</span>
    <span class="spacer" />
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

  <div class="layout">
    <aside id="sidebar" class="sidebar" :class="{ open: menuOpen }">
      <SideNav />
    </aside>
    <div v-if="menuOpen" class="scrim" @click="menuOpen = false" />
    <main id="content" class="content" @click="onContentClick">
      <aside class="logo-call" aria-label="Help wanted" data-testid="logo-call">
        <strong>Wanted: a logo.</strong> Madoyomi doesn't have a logo yet; the app still uses
        Tauri's default icon. If you'd like to design one, say hello in
        <a :href="`${REPO}/discussions/categories/ideas`" target="_blank" rel="noopener"
          >Discussions &rarr; Ideas</a
        >. It's needed as the app and installer icon (it has to read well at 16 px), on the release
        page, at the top of the README and on this site.
      </aside>
      <RouterView :key="route.path" />
      <PrevNext />
      <footer class="footer">
        <span>&copy; {{ year }} Madoyomi contributors &middot; MPL-2.0</span>
        <a :href="REPO" target="_blank" rel="noopener">GitHub</a>
        <a :href="`${REPO}/discussions`" target="_blank" rel="noopener">Discussions</a>
        <a :href="`${REPO}/issues/new/choose`" target="_blank" rel="noopener">Report a bug</a>
      </footer>
    </main>
  </div>
</template>
