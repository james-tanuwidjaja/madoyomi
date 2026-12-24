import { createRouter, createWebHistory, type RouteRecordRaw } from "vue-router";
import { home, movedAnchors, notFound, overview, pages, type Page } from "./pages";

const views = import.meta.glob<{ default: unknown }>("../pages/*.vue");
const repoDocs: Record<string, () => Promise<unknown>> = {
  "ROADMAP.md": () => import("../../ROADMAP.md"),
  "CHANGELOG.md": () => import("../../CHANGELOG.md"),
};

/** The component of a page's file (docs/pages/<name>.vue, or a repo markdown file). */
const load = (file: string) => {
  const view = file.startsWith("docs/pages/") ? views[`../${file.slice(5)}`] : repoDocs[file];
  if (!view) throw new Error(`${file} is missing`);
  return view as () => Promise<{ default: never }>;
};

const route = (page: Page): RouteRecordRaw => ({
  path: page.path,
  component: load(page.file),
  meta: { title: page.title },
});

const routes: RouteRecordRaw[] = [
  { path: home.path, name: "home", component: load(home.file), meta: { layout: "home" } },
  route(overview),
  ...pages.map(route),
  {
    path: "/:pathMatch(.*)*",
    name: "not-found",
    component: load(notFound.file),
    meta: { title: notFound.title },
  },
];

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior(to, _from, saved) {
    if (saved) return saved;
    if (to.hash) return { el: decodeURIComponent(to.hash), top: 92 };
    return { top: 0 };
  },
});

// An old link to a section that moved (src/pages.ts, movedAnchors) goes to its new place.
router.beforeEach((to) => {
  const moved = movedAnchors[to.path]?.[decodeURIComponent(to.hash.slice(1))];
  return moved
    ? {
        path: moved.split("#")[0],
        hash: moved.includes("#") ? `#${moved.split("#")[1]}` : "",
        replace: true,
      }
    : true;
});

router.afterEach((to) => {
  const title = to.meta.title as string | undefined;
  document.title = title
    ? `${title} - Madoyomi`
    : "Madoyomi - anime and manga on your Windows desktop";
});
