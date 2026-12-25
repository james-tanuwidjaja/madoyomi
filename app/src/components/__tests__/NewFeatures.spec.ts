import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";
import { createPinia, setActivePinia, type Pinia } from "pinia";
import { flushPromises, type VueWrapper } from "@vue/test-utils";
import { createMemoryHistory, createRouter, RouterView, type Router } from "vue-router";
import type { QueryClient } from "@tanstack/vue-query";

import { createQueryClient } from "../../api/realtime";
import { LAST_VERSION_KEY, useChangelogStore } from "../../stores/changelog";
import { SEEN_FEATURES_KEY } from "../../stores/newFeatures";
import { makeDownloadQueue } from "../../test/fixtures";
import { mountView, setBackendReady } from "../../test/mountView";

const tauri = vi.hoisted(() => ({ invoke: vi.fn(), getVersion: vi.fn() }));
vi.mock("@tauri-apps/api/app", () => ({ getVersion: tauri.getVersion }));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true, invoke: tauri.invoke }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
const ops = vi.hoisted(() => ({ fetchUpdateMarks: vi.fn(), fetchDownloadQueue: vi.fn() }));
vi.mock("../../api/operations", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...ops,
}));
vi.mock("../../../../CHANGELOG.md?raw", () => ({
  default: "## 1.2.0\n\n- Newer.\n\n## 1.1.0\n\n- First.\n",
}));
const list = vi.hoisted(() => [
  { id: "one", title: "Feature one", text: "It does one thing.", to: "/settings#settings-one" },
  { id: "two", title: "Feature two", text: "It does another.", to: "/library" },
]);
vi.mock("../../utils/newFeatures", () => ({ NEW_FEATURES: list }));

import AppShell from "../AppShell.vue";
import NewBadge from "../NewBadge.vue";

/*
 * After an update: the notification in the corner, its dots, the indicator in the rail, and the badge and the glow
 * where a feature is.
 */
let pinia: Pinia;
let queryClient: QueryClient;
let router: Router;
let wrapper: VueWrapper;
/** Tells every observed element it's on screen, or isn't there yet. */
let onScreen: boolean;
const observers: (() => void)[] = [];

const card = () => wrapper.find("[data-testid='new-features']");
const dots = () => wrapper.findAll("[data-testid='new-dot']").length;
const indicator = () => wrapper.find("[data-action='show-new-features']");
const row = (id: string) => wrapper.find<HTMLElement>(`#row-${id}`);

/** A page with the feature on it. */
const page = (id: string) => ({
  render: () =>
    h("div", { class: "row", id: `row-${id}` }, [
      h(NewBadge, { feature: id as never }),
      h("button", "Switch"),
    ]),
});
const App = defineComponent({ render: () => h(AppShell, () => h(RouterView)) });

async function startApp(at = "/browse") {
  pinia = createPinia();
  setActivePinia(pinia);
  queryClient = createQueryClient();
  setBackendReady();
  await useChangelogStore().start();
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/settings", component: page("one") },
      { path: "/library", component: page("two") },
      { path: "/:any(.*)*", component: { render: () => null } },
    ],
  });
  await router.push(at);
  wrapper = mountView(App, { pinia, queryClient, router });
  await flushPromises();
}

function stopApp() {
  wrapper.unmount();
  queryClient.clear();
  document.body.innerHTML = "";
  observers.length = 0;
}

async function updateFrom(version: string) {
  localStorage.setItem(LAST_VERSION_KEY, version);
  await startApp();
}

beforeEach(() => {
  localStorage.clear();
  onScreen = true;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private readonly cb: (entries: { isIntersecting: boolean }[]) => void) {}
      observe() {
        observers.push(() => this.cb([{ isIntersecting: onScreen }]));
        this.cb([{ isIntersecting: onScreen }]);
      }
      disconnect() {}
    },
  );
  tauri.invoke.mockResolvedValue(undefined);
  tauri.getVersion.mockResolvedValue("1.1.0");
  ops.fetchUpdateMarks.mockResolvedValue({});
  ops.fetchDownloadQueue.mockResolvedValue(makeDownloadQueue());
});

afterEach(() => {
  stopApp();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("the notification after an update", () => {
  it("lists the new features with a dot each, by itself only once", async () => {
    await updateFrom("1.0.1");
    expect(card().text()).toContain("Madoyomi was updated to 1.1.0");
    expect(wrapper.findAll("[data-new-feature]").map((e) => e.find(".title").text())).toEqual([
      "Feature one",
      "Feature two",
    ]);
    expect(dots()).toBe(2);
    expect(document.querySelector("[data-testid='changelog-dialog']")).toBeNull();

    stopApp();
    await startApp();
    expect(card().exists()).toBe(false);
    expect(indicator().text()).toContain("2");
  });

  it("leads to the clicked feature, which glows, and takes its dot off", async () => {
    await updateFrom("1.0.1");
    await wrapper.find("[data-new-feature='one']").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe("/settings#settings-one");
    expect(row("one").classes()).toContain("feature-glow");
    expect(document.activeElement).toBe(row("one").find("button").element);
    // it doesn't cover what it leads to
    expect(card().exists()).toBe(false);
    expect(indicator().text()).toContain("1");
    await indicator().trigger("click");
    expect(dots()).toBe(1);

    await wrapper.find("[data-new-feature='two']").trigger("click");
    await flushPromises();
    expect(row("two").classes()).toContain("feature-glow");
    expect(indicator().exists()).toBe(false);
    stopApp();
    await startApp();
    expect(indicator().exists()).toBe(false);
  });

  it("keeps the indicator when it is closed, which opens it again", async () => {
    await updateFrom("1.0.1");
    await wrapper.find("[data-action='close-new-features']").trigger("click");
    expect(card().exists()).toBe(false);
    await indicator().trigger("click");
    expect(card().text()).toContain("New features in Madoyomi");
    expect(dots()).toBe(2);
    await indicator().trigger("click");
    expect(card().exists()).toBe(false);
  });

  it("marks all of them as seen, badges too", async () => {
    await updateFrom("1.0.1");
    await wrapper.find("[data-action='see-all-features']").trigger("click");
    expect(card().exists()).toBe(false);
    expect(indicator().exists()).toBe(false);
    await router.push("/library");
    await flushPromises();
    expect(row("two").text()).not.toContain("New");
  });

  it("only says so after an update with nothing new in it, and leads to all changes", async () => {
    localStorage.setItem(SEEN_FEATURES_KEY, JSON.stringify({ opened: ["one", "two"], shown: [] }));
    await updateFrom("1.0.1");
    expect(card().text()).toContain("Madoyomi was updated to 1.1.0");
    expect(wrapper.find("[data-new-feature]").exists()).toBe(false);
    await wrapper.find("[data-action='show-all-changes']").trigger("click");
    await flushPromises();
    expect(document.querySelector("[data-testid='changelog-dialog']")).not.toBeNull();
  });

  it("has nothing new on a new install", async () => {
    await startApp("/library");
    expect(card().exists()).toBe(false);
    expect(indicator().exists()).toBe(false);
    expect(row("two").text()).toBe("Switch");
  });
});

describe("the New badge", () => {
  it("stays until the feature was on screen, then goes the next time", async () => {
    onScreen = false;
    localStorage.setItem(LAST_VERSION_KEY, "1.0.1");
    await startApp("/library");
    expect(row("two").text()).toContain("New");
    onScreen = true;
    observers.forEach((tell) => tell());
    await flushPromises();
    // not while the user looks at it
    expect(row("two").text()).toContain("New");

    await router.push("/browse");
    await router.push("/library");
    await flushPromises();
    expect(row("two").text()).not.toContain("New");
    // seeing it isn't clicking it
    expect(indicator().text()).toContain("2");
  });

  it("reads a broken list as nothing seen", async () => {
    localStorage.setItem(SEEN_FEATURES_KEY, "{ not json");
    await updateFrom("1.0.1");
    expect(dots()).toBe(2);
  });
});
