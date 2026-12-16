import {
  createRouter,
  createWebHistory,
  type RouteRecordRaw,
  type RouterHistory,
} from "vue-router";
import type { MediaKind } from "../api/types";
import { useMediaKindStore } from "../stores/mediaKind";

/** The sidebar items (src/components/AppShell.vue). */
export type NavItem =
  "library" | "updates" | "history" | "browse" | "extensions" | "downloads" | "settings";

declare module "vue-router" {
  interface RouteMeta {
    /** The page title (and the document title). */
    title?: string;
    /** The sidebar item to mark active. */
    nav?: NavItem;
    /**
     * A page reached from several sections (a details page, from Browse or the Library) keeps marking the section it
     * was opened from; `nav` is only the default, for a page opened directly.
     */
    navFromPrevious?: boolean;
    /** The route's own kind: opening it sets the anime/manga switch. */
    kind?: MediaKind;
    /** Where to go when the switch changes to another kind: the route only makes sense for one kind. */
    kindScopedTo?: string;
    /** Shown without the app shell (the reader takes the whole window). */
    bare?: boolean;
  }
}

/**
 * The app's routes, plus `/downloads` (the sidebar's placeholder), a not-found page, the
 * reader (`/manga/:id/read/:chapterId?page=N`, without the shell), `/history` (the kind's
 * history; `/anime/:id?play=<episodeId>` opens an episode's picker, History's resume), `/updates`
 * (the kind's new episodes or chapters, the library update check), `/anime/:id/watch`, the player view over the
 * details page while an episode plays in the Madoyomi window, `/browse/search?q=...`, global search, and the
 * migration pages: `/anime/:id/migrate` and `/manga/:id/migrate` (one title), `/browse/migrate` (Browse's Migrate
 * tab) and `/browse/migrate/:sourceId` (several titles of a source).
 */
export const routes: RouteRecordRaw[] = [
  { path: "/", redirect: "/library" },
  {
    path: "/library",
    name: "library",
    component: () => import("../views/LibraryView.vue"),
    meta: { title: "Library", nav: "library" },
  },
  {
    path: "/updates",
    name: "updates",
    component: () => import("../views/UpdatesView.vue"),
    meta: { title: "Updates", nav: "updates" },
  },
  {
    path: "/history",
    name: "history",
    component: () => import("../views/HistoryView.vue"),
    meta: { title: "History", nav: "history" },
  },
  {
    path: "/browse",
    name: "browse",
    component: () => import("../views/BrowseView.vue"),
    meta: { title: "Browse", nav: "browse" },
  },
  {
    // Global search: follows the anime/manga switch itself (the same query on the other kind's sources)
    path: "/browse/search",
    name: "global-search",
    component: () => import("../views/GlobalSearchView.vue"),
    meta: { title: "Search", nav: "browse" },
  },
  {
    // Browse's Migrate tab: the library's titles by source
    path: "/browse/migrate",
    name: "migrate",
    component: () => import("../views/MigrateSourcesView.vue"),
    meta: { title: "Migrate", nav: "browse" },
  },
  {
    // Several titles of one source at once
    path: "/browse/migrate/:sourceId",
    name: "migrate-source",
    component: () => import("../views/MigrateTitlesView.vue"),
    props: true,
    meta: { title: "Migrate", nav: "browse", kindScopedTo: "/browse/migrate" },
  },
  {
    path: "/browse/:sourceId",
    name: "source",
    component: () => import("../views/SourceView.vue"),
    props: true,
    meta: { title: "Source", nav: "browse", kindScopedTo: "/browse" },
  },
  {
    path: "/anime/:id(\\d+)",
    name: "anime",
    component: () => import("../views/AnimeDetailsView.vue"),
    props: (route) => ({ id: Number(route.params.id) }),
    meta: {
      title: "Anime",
      nav: "library",
      navFromPrevious: true,
      kind: "anime",
      kindScopedTo: "/library",
    },
    children: [
      {
        // Episodes in the Madoyomi window: over the details page, which stays mounted under it
        path: "watch",
        name: "watch",
        component: () => import("../views/PlayerView.vue"),
        props: (route) => ({ id: Number(route.params.id) }),
        meta: { title: "Watching" },
      },
    ],
  },
  {
    path: "/manga/:id(\\d+)",
    name: "manga",
    component: () => import("../views/MangaDetailsView.vue"),
    props: (route) => ({ id: Number(route.params.id) }),
    meta: {
      title: "Manga",
      nav: "library",
      navFromPrevious: true,
      kind: "manga",
      kindScopedTo: "/library",
    },
  },
  {
    path: "/anime/:id(\\d+)/migrate",
    name: "anime-migrate",
    component: () => import("../views/MigrateEntryView.vue"),
    props: (route) => ({ kind: "anime", id: Number(route.params.id) }),
    meta: {
      title: "Migrate",
      nav: "library",
      navFromPrevious: true,
      kind: "anime",
      kindScopedTo: "/library",
    },
  },
  {
    path: "/manga/:id(\\d+)/migrate",
    name: "manga-migrate",
    component: () => import("../views/MigrateEntryView.vue"),
    props: (route) => ({ kind: "manga", id: Number(route.params.id) }),
    meta: {
      title: "Migrate",
      nav: "library",
      navFromPrevious: true,
      kind: "manga",
      kindScopedTo: "/library",
    },
  },
  {
    path: "/manga/:id(\\d+)/read/:chapterId(\\d+)",
    name: "reader",
    component: () => import("../views/ReaderView.vue"),
    props: (route) => ({ id: Number(route.params.id), chapterId: Number(route.params.chapterId) }),
    meta: { title: "Reader", kind: "manga", bare: true },
  },
  {
    path: "/extensions",
    name: "extensions",
    component: () => import("../views/ExtensionsView.vue"),
    meta: { title: "Extensions", nav: "extensions" },
  },
  {
    path: "/repos",
    name: "repos",
    component: () => import("../views/ReposView.vue"),
    meta: { title: "Repos", nav: "extensions" },
  },
  {
    path: "/downloads",
    name: "downloads",
    component: () => import("../views/DownloadsView.vue"),
    meta: { title: "Downloads", nav: "downloads" },
  },
  {
    path: "/settings",
    name: "settings",
    component: () => import("../views/SettingsView.vue"),
    meta: { title: "Settings", nav: "settings" },
  },
  {
    path: "/settings/source/:id",
    name: "source-settings",
    component: () => import("../views/SourceSettingsView.vue"),
    props: true,
    meta: { title: "Source settings", nav: "settings", kindScopedTo: "/settings" },
  },
  {
    path: "/:pathMatch(.*)*",
    name: "not-found",
    component: () => import("../views/NotFoundView.vue"),
    meta: { title: "Not found" },
  },
];

export function createAppRouter(history: RouterHistory = createWebHistory()) {
  const router = createRouter({ history, routes });
  router.beforeEach((to) => {
    // `/anime/:id` and `/manga/:id` switch the sidebar to their kind.
    if (to.meta.kind) useMediaKindStore().set(to.meta.kind);
  });
  router.afterEach((to) => {
    document.title = to.meta.title ? `${to.meta.title} · Madoyomi` : "Madoyomi";
  });
  return router;
}

export const router = createAppRouter();
