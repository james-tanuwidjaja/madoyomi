import { afterEach, describe, expect, it } from "vitest";
import { h } from "vue";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createRouter, createWebHistory, type Router } from "vue-router";

import PageLayout from "../PageLayout.vue";

/* A page's Back button (a page below a section) and its width. */
const Empty = { render: () => null };

let wrapper: VueWrapper | undefined;

async function mountAt(path: string, props: Record<string, unknown>) {
  window.history.replaceState(null, "", "/");
  const router: Router = createRouter({
    history: createWebHistory(),
    routes: [{ path: "/:any(.*)*", component: Empty }],
  });
  await router.replace(path);
  await router.isReady();
  wrapper = mount(PageLayout, {
    props,
    slots: { default: () => h("p", "content") },
    attachTo: document.body,
    global: { plugins: [router] },
  });
  return router;
}

async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 20));
  await flushPromises();
}

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
});

describe("PageLayout", () => {
  it("has no Back button without `back`", async () => {
    await mountAt("/library", { title: "Library" });
    expect(wrapper!.find('[data-action="back"]').exists()).toBe(false);
  });

  it("goes back to the page before, else to its section", async () => {
    const router = await mountAt("/anime/1", { back: "/library" });
    const back = wrapper!.find('[data-action="back"]');
    expect(back.text()).toBe("Back");

    // opened directly: its section
    await back.trigger("click");
    await settle();
    expect(router.currentRoute.value.fullPath).toBe("/library");

    // opened from Browse: back there
    await router.push("/browse/5");
    await router.push("/anime/1");
    await wrapper!.find('[data-action="back"]').trigger("click");
    await settle();
    expect(router.currentRoute.value.fullPath).toBe("/browse/5");
  });

  it("takes the window's width unless it is narrow", async () => {
    await mountAt("/library", { title: "Library" });
    expect(wrapper!.find(".page").classes()).not.toContain("narrow");
    await wrapper!.setProps({ narrow: true });
    expect(wrapper!.find(".page").classes()).toContain("narrow");
  });
});
