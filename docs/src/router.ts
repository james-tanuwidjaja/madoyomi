import { createRouter, createWebHistory, type RouteRecordRaw } from "vue-router";
import { pagePath, pages, roadmapPage } from "./pages";

const modules = import.meta.glob<{ default: unknown }>("../guide/*.md");

const load = (slug: string) => {
  const mod = modules[`../guide/${slug}.md`];
  if (!mod) throw new Error(`guide/${slug}.md is missing`);
  return mod as () => Promise<{ default: never }>;
};

const routes: RouteRecordRaw[] = [
  { path: "/", name: "home", component: load("index"), meta: { title: "" } },
  ...pages.map((p) => ({
    path: pagePath(p.slug),
    name: p.slug,
    component: load(p.slug),
    meta: { title: p.title },
  })),
  {
    path: roadmapPage.path,
    name: "roadmap",
    component: () => import("../../ROADMAP.md"),
    meta: { title: roadmapPage.title },
  },
  {
    path: "/:pathMatch(.*)*",
    name: "not-found",
    component: load("not-found"),
    meta: { title: "Not found" },
  },
];

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior(to, _from, saved) {
    if (saved) return saved;
    if (to.hash) return { el: decodeURIComponent(to.hash), top: 72 };
    return { top: 0 };
  },
});

router.afterEach((to) => {
  const title = to.meta.title as string | undefined;
  document.title = title ? `${title} - Madoyomi user guide` : "Madoyomi user guide";
});
