import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia, type Pinia } from "pinia";
import { flushPromises, type VueWrapper } from "@vue/test-utils";
import type { QueryClient } from "@tanstack/vue-query";

import { createQueryClient } from "../../api/realtime";
import { useAppUpdateStore } from "../../stores/appUpdate";
import {
  DESIGN_FEEDBACK_URL,
  LAST_VERSION_KEY,
  OLD_VERSION,
  useChangelogStore,
} from "../../stores/changelog";
import { makeDownloadQueue } from "../../test/fixtures";
import { mountView, setBackendReady } from "../../test/mountView";

const tauri = vi.hoisted(() => ({
  isTauri: vi.fn(() => true),
  invoke: vi.fn(),
  getVersion: vi.fn(),
}));
vi.mock("@tauri-apps/api/app", () => ({ getVersion: tauri.getVersion }));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: tauri.isTauri, invoke: tauri.invoke }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
const opener = vi.hoisted(() => ({ openUrl: vi.fn() }));
vi.mock("@tauri-apps/plugin-opener", () => opener);
const ops = vi.hoisted(() => ({ fetchUpdateMarks: vi.fn(), fetchDownloadQueue: vi.fn() }));
vi.mock("../../api/operations", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...ops,
}));
vi.mock("../../../../CHANGELOG.md?raw", () => ({
  default: [
    "# Changelog",
    "For contributors.",
    "## Unreleased",
    "- Not out yet.",
    "## 1.1.0",
    "- Newest.",
    "## 1.0.0",
    "A new design: see https://example.com/new.",
    "- First.",
    "- Second.",
    "## 0.6.0",
    "- Old.",
  ].join("\n\n"),
}));

import AppShell from "../AppShell.vue";

/*
 * The changelog dialog, opened from the version in the rail: the version in use first, without Unreleased; and by
 * itself once after an update from the old design. After any other update the notification opens instead (NewFeatures.spec.ts).
 */
let pinia: Pinia;
let queryClient: QueryClient;
let wrapper: VueWrapper;
/** Whether the data folder is one that a version before this start used. */
let hadData: boolean;

const dialog = () => document.querySelector("[data-testid='changelog-dialog']");
const railVersion = () => wrapper.find<HTMLButtonElement>(".rail [data-action='show-changelog']");
const versions = () =>
  [...document.querySelectorAll("[data-version]")].map((e) => e.getAttribute("data-version"));

/** A start of the app: the store first, as in main.ts. */
async function startApp() {
  pinia = createPinia();
  setActivePinia(pinia);
  queryClient = createQueryClient();
  setBackendReady();
  await useChangelogStore().start();
  wrapper = mountView(AppShell, { pinia, queryClient });
  await flushPromises();
}

function stopApp() {
  wrapper.unmount();
  queryClient.clear();
  document.body.innerHTML = "";
}

beforeEach(() => {
  localStorage.clear();
  hadData = false;
  tauri.invoke.mockImplementation(async (command: string) =>
    command === "had_data" ? hadData : undefined,
  );
  tauri.isTauri.mockReturnValue(true);
  tauri.getVersion.mockResolvedValue("1.0.0");
  ops.fetchUpdateMarks.mockResolvedValue({});
  ops.fetchDownloadQueue.mockResolvedValue(makeDownloadQueue());
});

afterEach(() => {
  stopApp();
  vi.clearAllMocks();
});

describe("the changelog from the version", () => {
  it("opens with the version in use first, the others below, and nothing that isn't released", async () => {
    await startApp();
    expect(dialog()).toBeNull();
    expect(railVersion().text()).toBe("v1.0.0");

    await railVersion().trigger("click");
    await flushPromises();
    expect(dialog()?.textContent).toContain("You have 1.0.0.");
    expect(versions()).toEqual(["1.0.0", "1.1.0", "0.6.0"]);
    const first = document.querySelector("[data-version='1.0.0']")!;
    expect(first.textContent).toContain("Your version");
    expect([...first.querySelectorAll("li")].map((li) => li.textContent)).toEqual([
      "First.",
      "Second.",
    ]);
    expect(dialog()?.textContent).not.toContain("Not out yet");
    expect(dialog()?.textContent).not.toContain("For contributors");
  });

  it("is a button for the keyboard, and gets the focus back when the dialog closes", async () => {
    await startApp();
    const button = railVersion().element;
    // Enter and Space click a real button that can have the focus
    expect(button.tagName).toBe("BUTTON");
    button.focus();
    expect(document.activeElement).toBe(button);
    button.click();
    await flushPromises();
    expect(document.activeElement?.getAttribute("data-action")).toBe("close-changelog");

    document.activeElement!.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    await flushPromises();
    expect(dialog()).toBeNull();
    await vi.waitFor(() => expect(document.activeElement).toBe(button));
  });

  it("links the version's release on GitHub", async () => {
    await startApp();
    await railVersion().trigger("click");
    await flushPromises();
    document.querySelector<HTMLElement>("[data-action='open-release']")!.click();
    await vi.waitFor(() =>
      expect(opener.openUrl).toHaveBeenCalledWith(
        "https://github.com/james-tanuwidjaja/madoyomi/releases/tag/v1.0.0",
      ),
    );
  });

  it("shows no version in a plain browser, and keeps nothing", async () => {
    tauri.isTauri.mockReturnValue(false);
    hadData = true;
    await startApp();
    expect(railVersion().exists()).toBe(false);
    expect(dialog()).toBeNull();
    expect(localStorage.getItem(LAST_VERSION_KEY)).toBeNull();
  });
});

describe("What's new after an update", () => {
  it("opens once after an update from a version that kept its number", async () => {
    localStorage.setItem(LAST_VERSION_KEY, "0.9.0");
    await startApp();
    expect(dialog()?.textContent).toContain("Madoyomi was updated to 1.0.0.");

    stopApp();
    await startApp();
    expect(dialog()).toBeNull();
  });

  it("opens after an update from 0.6.0 or before, which only left its data", async () => {
    hadData = true;
    localStorage.setItem("madoyomi.theme", "dark");
    await startApp();
    expect(dialog()).not.toBeNull();
    expect(localStorage.getItem("madoyomi.theme")).toBe("dark");
    expect(localStorage.getItem(LAST_VERSION_KEY)).toBe("1.0.0");
  });

  it("stays closed on a new install and after going back to an older version", async () => {
    await startApp();
    expect(dialog()).toBeNull();
    stopApp();

    localStorage.setItem(LAST_VERSION_KEY, "1.1.0");
    await startApp();
    expect(dialog()).toBeNull();
    expect(localStorage.getItem(LAST_VERSION_KEY)).toBe("1.0.0");
  });

  it("waits while the update dialog is open", async () => {
    localStorage.setItem(LAST_VERSION_KEY, "0.6.0");
    await startApp();
    const updates = useAppUpdateStore();
    updates.available = {
      version: "1.1.0",
      currentVersion: "1.0.0",
      notes: "- Newest.",
      date: null,
      canInstall: true,
    };
    await flushPromises();
    expect(dialog()).toBeNull();
    updates.later();
    await flushPromises();
    expect(dialog()).not.toBeNull();
  });
});

describe("the new design's notice", () => {
  const notice = () => document.querySelector("[data-testid='new-design']");
  const click = async (action: string) => {
    document.querySelector<HTMLElement>(`[data-action='${action}']`)!.click();
    await flushPromises();
  };
  const goBackCalls = () =>
    tauri.invoke.mock.calls.filter(([command]) => command === "go_back_to_old_design");

  async function update(install: "nsis" | "msi" = "nsis", version = "1.0.0") {
    hadData = true;
    tauri.getVersion.mockResolvedValue(version);
    await startApp();
    useAppUpdateStore().settings = {
      checkOnStart: false,
      skippedVersion: null,
      currentVersion: version,
      install,
      releasesUrl: "https://example.com/",
    };
    await flushPromises();
  }

  it("shows after an update from the old design to any version, once, in place of the intro", async () => {
    await update("nsis", "1.1.0");
    expect(dialog()?.textContent).toContain("Madoyomi was updated to 1.1.0");
    expect(notice()?.textContent).toContain("Madoyomi has a new design");
    expect(document.querySelector("[data-version='1.0.0']")?.textContent).not.toContain(
      "A new design: see",
    );
    await click("see-new-design");
    await vi.waitFor(() =>
      expect(opener.openUrl).toHaveBeenCalledWith(
        "https://james-tanuwidjaja.github.io/madoyomi/guide/new-design",
      ),
    );

    stopApp();
    await startApp();
    expect(dialog()).toBeNull();
    await railVersion().trigger("click");
    await flushPromises();
    expect(notice()).toBeNull();
  });

  it("isn't there on a new install, which has the intro, nor after an update from the new design", async () => {
    await startApp();
    await railVersion().trigger("click");
    await flushPromises();
    expect(notice()).toBeNull();
    expect(document.querySelector("[data-version='1.0.0']")?.textContent).toContain(
      "A new design: see",
    );
    stopApp();

    localStorage.setItem(LAST_VERSION_KEY, "1.0.0");
    tauri.getVersion.mockResolvedValue("1.1.0");
    await startApp();
    expect(dialog()).toBeNull();
    await railVersion().trigger("click");
    await flushPromises();
    expect(notice()).toBeNull();
  });

  it("asks before it goes back, then installs the old version with the dialog kept open", async () => {
    await update();
    await click("ask-go-back");
    expect(notice()?.textContent).toContain(`Go back to ${OLD_VERSION}?`);
    expect(notice()?.textContent).toContain(`${OLD_VERSION} gets no security fixes`);
    const button = (a: string) => notice()!.querySelector(`[data-action='${a}']`)!;
    expect(button("keep-new-design").classList).toContain("btn-accent");
    expect(button("go-back").classList).not.toContain("btn-accent");
    expect(button("go-back").textContent).toContain("Not recommended");
    await click("keep-new-design");
    expect(notice()?.textContent).toContain("Madoyomi has a new design");
    expect(goBackCalls()).toHaveLength(0);

    tauri.invoke.mockReturnValue(new Promise(() => {}));
    await click("ask-go-back");
    await click("go-back");
    expect(goBackCalls()).toHaveLength(1);
    expect(notice()?.querySelector("[data-testid='app-update-progress']")).not.toBeNull();
    // back in the new design the notice doesn't come again: the user has seen it
    expect(localStorage.getItem(LAST_VERSION_KEY)).toBe("1.0.0");
    await click("close-changelog");
    expect(dialog()).not.toBeNull();
  });

  it("says why it failed, and stays as it was", async () => {
    await update();
    tauri.invoke.mockRejectedValue({
      message: "The download failed: offline",
      needsRestart: false,
    });
    await click("ask-go-back");
    await click("go-back");
    expect(notice()?.querySelector("[role='alert']")?.textContent).toBe(
      "The download failed: offline",
    );
    expect(document.querySelector("[data-action='go-back']")).not.toBeNull();
  });

  it("asks what's wrong with the new design next to the way back, in a new discussion on GitHub", async () => {
    await update();
    await click("ask-go-back");
    expect(notice()?.textContent).toContain("won't get new features or fixes");
    expect(notice()?.textContent).toContain("Check now");
    await click("design-feedback");
    await vi.waitFor(() => expect(opener.openUrl).toHaveBeenCalledWith(DESIGN_FEEDBACK_URL));
    expect(DESIGN_FEEDBACK_URL).toMatch(
      /^https:\/\/github\.com\/.+\/discussions\/new\?category=ideas&/,
    );
    expect(goBackCalls()).toHaveLength(0);
  });

  it("opens the old version's release page on an MSI install", async () => {
    await update("msi");
    await click("ask-go-back");
    expect(notice()?.textContent).toContain("Open the release page");
    await click("go-back");
    expect(goBackCalls()).toHaveLength(0);
    await vi.waitFor(() =>
      expect(opener.openUrl).toHaveBeenCalledWith(
        `https://github.com/james-tanuwidjaja/madoyomi/releases/tag/v${OLD_VERSION}`,
      ),
    );
  });
});
