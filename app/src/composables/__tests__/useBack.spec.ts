import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createRouter, createWebHistory, type Router } from "vue-router";

import { isBackGesture, useBack, useBackGestures } from "../useBack";

/*
 * Back navigation: the app's history (vue-router's web history keeps the page before in its state), a fallback for a
 * page opened with nothing before it, and the mouse's back button and Alt+Left.
 */
const Empty = { render: () => null };

let router: Router;
let wrapper: VueWrapper | undefined;
let nav: ReturnType<typeof useBack>;

async function start(path: string) {
  // A fresh history each time: jsdom keeps the window's between tests
  window.history.replaceState(null, "", "/");
  router = createRouter({
    history: createWebHistory(),
    routes: [{ path: "/:any(.*)*", component: Empty }],
  });
  await router.replace(path);
  await router.isReady();
  wrapper = mount(
    defineComponent({
      setup() {
        nav = useBack();
        useBackGestures();
        return () => h("div");
      },
    }),
    { attachTo: document.body, global: { plugins: [router] } },
  );
}

/** A history step lands on popstate, which jsdom fires a moment later. */
async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 20));
  await flushPromises();
}

function mouse(type: "mousedown" | "mouseup", button: number) {
  const e = new MouseEvent(type, { button, bubbles: true, cancelable: true });
  window.dispatchEvent(e);
  return e;
}

function key(init: KeyboardEventInit) {
  const e = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  window.dispatchEvent(e);
  return e;
}

beforeEach(() => {
  wrapper = undefined;
});

afterEach(() => {
  wrapper?.unmount();
});

describe("isBackGesture", () => {
  it("is the mouse's back button and Alt+Left alone", () => {
    expect(isBackGesture(new MouseEvent("mouseup", { button: 3 }))).toBe(true);
    expect(isBackGesture(new MouseEvent("mouseup", { button: 0 }))).toBe(false);
    expect(isBackGesture(new MouseEvent("mouseup", { button: 4 }))).toBe(false);
    expect(isBackGesture(new KeyboardEvent("keydown", { key: "ArrowLeft", altKey: true }))).toBe(
      true,
    );
    expect(isBackGesture(new KeyboardEvent("keydown", { key: "ArrowLeft" }))).toBe(false);
    expect(
      isBackGesture(
        new KeyboardEvent("keydown", { key: "ArrowLeft", altKey: true, shiftKey: true }),
      ),
    ).toBe(false);
    expect(
      isBackGesture(
        new KeyboardEvent("keydown", { key: "ArrowLeft", altKey: true, ctrlKey: true }),
      ),
    ).toBe(false);
    expect(isBackGesture(new KeyboardEvent("keydown", { key: "ArrowRight", altKey: true }))).toBe(
      false,
    );
  });
});

describe("useBack", () => {
  it("can't go back on the first page, and goes to the fallback instead", async () => {
    await start("/anime/1");
    expect(nav.canGoBack.value).toBe(false);

    nav.back();
    await settle();
    expect(router.currentRoute.value.fullPath).toBe("/anime/1");

    nav.back("/library");
    await settle();
    expect(router.currentRoute.value.fullPath).toBe("/library");
    // the fallback is a new page: the details page is before it
    expect(nav.canGoBack.value).toBe(true);
  });

  it("goes back to the page before rather than to the fallback", async () => {
    await start("/browse/5");
    await router.push("/anime/1");
    expect(nav.canGoBack.value).toBe(true);

    nav.back("/library");
    await settle();
    expect(router.currentRoute.value.fullPath).toBe("/browse/5");
    expect(nav.canGoBack.value).toBe(false);
  });
});

describe("useBackGestures", () => {
  it("goes back on the mouse's back button, and keeps WebView2 from going back too", async () => {
    await start("/library");
    await router.push("/anime/1");

    expect(mouse("mousedown", 3).defaultPrevented).toBe(true);
    expect(mouse("mouseup", 3).defaultPrevented).toBe(true);
    await settle();
    expect(router.currentRoute.value.fullPath).toBe("/library");

    // other buttons are left alone
    expect(mouse("mouseup", 0).defaultPrevented).toBe(false);
  });

  it("goes back on Alt+Left, unless the page handled the key itself", async () => {
    await start("/library");
    await router.push("/browse");
    await router.push("/browse/5");

    expect(key({ key: "ArrowLeft", altKey: true }).defaultPrevented).toBe(true);
    await settle();
    expect(router.currentRoute.value.fullPath).toBe("/browse");

    const handled = new KeyboardEvent("keydown", {
      key: "ArrowLeft",
      altKey: true,
      cancelable: true,
    });
    handled.preventDefault();
    window.dispatchEvent(handled);
    key({ key: "ArrowLeft" });
    key({ key: "ArrowLeft", altKey: true, repeat: true });
    await settle();
    expect(router.currentRoute.value.fullPath).toBe("/browse");
  });

  it("does nothing on the first page", async () => {
    await start("/library");
    key({ key: "ArrowLeft", altKey: true });
    mouse("mouseup", 3);
    await settle();
    expect(router.currentRoute.value.fullPath).toBe("/library");
  });

  it("stops listening when its component unmounts", async () => {
    await start("/library");
    await router.push("/history");
    wrapper!.unmount();
    wrapper = undefined;
    const e = key({ key: "ArrowLeft", altKey: true });
    await settle();
    // the router stops with its app: the window's location shows nothing went back
    expect(e.defaultPrevented).toBe(false);
    expect(window.location.pathname).toBe("/history");
  });
});
