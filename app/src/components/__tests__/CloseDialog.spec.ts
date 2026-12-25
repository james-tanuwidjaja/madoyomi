import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia, type Pinia } from "pinia";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";

const shell = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true, invoke: shell.invoke }));
vi.mock("../../api/operations", () => ({ playbackControl: vi.fn() }));

import CloseDialog from "../CloseDialog.vue";
import { useBackgroundStore } from "../../stores/background";

let pinia: Pinia;
let wrapper: VueWrapper;

const dialog = () => document.querySelector("[data-testid='close-dialog']");
const button = (action: string) =>
  document.querySelector<HTMLButtonElement>(`[data-action='${action}']`)!;

beforeEach(async () => {
  vi.clearAllMocks();
  shell.invoke.mockResolvedValue(undefined);
  pinia = createPinia();
  setActivePinia(pinia);
  wrapper = mount(CloseDialog, { attachTo: document.body, global: { plugins: [pinia] } });
  expect(dialog()).toBeNull();
  useBackgroundStore().asking = true;
  await flushPromises();
});

afterEach(() => {
  wrapper.unmount();
  document.body.innerHTML = "";
});

describe("CloseDialog", () => {
  it("has Quit as the default, and says where to change the answer", () => {
    expect(button("close-quit").classList).toContain("btn-accent");
    expect(document.activeElement).toBe(button("close-quit"));
    expect(button("close-background").classList).not.toContain("btn-accent");
    expect(dialog()!.textContent).toMatch(
      /Settings \u2192 General \u2192 Keep running in the background/,
    );
  });

  it.each([
    ["close-quit", "quit"],
    ["close-background", "background"],
  ])("%s answers %s, once", async (action, answer) => {
    button(action).click();
    await flushPromises();
    expect(shell.invoke.mock.calls).toEqual([["answer_close", { answer }]]);
    expect(dialog()).toBeNull();
  });

  it("keeps the window open on Esc", async () => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await flushPromises();
    expect(shell.invoke.mock.calls).toEqual([["answer_close", { answer: "cancel" }]]);
    expect(dialog()).toBeNull();
  });
});
