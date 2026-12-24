import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { h } from "vue";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";

import PopMenu from "../PopMenu.vue";

/* The icon button with a small menu: it closes on a button, stays for a checkbox, and the arrow keys move in it. */
const onFirst = vi.fn();
let wrapper: VueWrapper;

const item = (id: string) => document.body.querySelector<HTMLElement>(`#${id}`);
const press = (key: string) =>
  document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));

beforeEach(async () => {
  wrapper = mount(PopMenu, {
    props: { icon: "more", label: "More", marked: true },
    attrs: { "data-action": "more" },
    slots: {
      default: () => [
        h("button", { id: "first", class: "menu-item", onClick: onFirst }, "First"),
        h("label", [h("input", { id: "second", type: "checkbox" }), "Second"]),
        h("button", { id: "off", disabled: true }, "Off"),
      ],
    },
    attachTo: document.body,
  });
  await wrapper.find("button").trigger("click");
  await flushPromises();
});

afterEach(() => {
  wrapper.unmount();
  vi.clearAllMocks();
});

describe("PopMenu", () => {
  it("names its button, passes attributes to it and marks it", () => {
    const button = wrapper.find('[data-action="more"]');
    expect(button.attributes("aria-label")).toBe("More");
    expect(button.find(".dot").exists()).toBe(true);
    expect(button.attributes("aria-expanded")).toBe("true");
  });

  it("closes after a button, and stays open for a checkbox", async () => {
    item("second")!.click();
    await flushPromises();
    expect((item("second") as HTMLInputElement).checked).toBe(true);

    item("first")!.click();
    await flushPromises();
    expect(onFirst).toHaveBeenCalledTimes(1);
    expect(item("first")).toBeNull();
  });

  it("moves between the items that are on with the arrow keys, round the ends", () => {
    item("first")!.focus();
    press("ArrowDown");
    expect(document.activeElement).toBe(item("second"));
    press("ArrowDown");
    expect(document.activeElement).toBe(item("first"));
    press("ArrowUp");
    expect(document.activeElement).toBe(item("second"));
  });
});
