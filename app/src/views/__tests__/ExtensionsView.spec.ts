import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia, type Pinia } from "pinia";
import { flushPromises, type VueWrapper } from "@vue/test-utils";
import type { QueryClient } from "@tanstack/vue-query";

import { createQueryClient } from "../../api/realtime";
import { ApiError } from "../../api/client";
import { LOCAL_SOURCE_PKG, type Extension } from "../../api/types";
import { useEventsStore } from "../../stores/events";
import { useMediaKindStore } from "../../stores/mediaKind";
import { installed, makeExtension, makeStore, ANIME_STORE_URL } from "../../test/fixtures";
import { mountView, setBackendReady } from "../../test/mountView";

const ops = vi.hoisted(() => ({
  fetchExtensions: vi.fn(),
  fetchExtensionStores: vi.fn(),
  updateExtension: vi.fn(),
  trustExtension: vi.fn(),
  setRefuseRisky: vi.fn(),
}));

vi.mock("../../api/operations", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...ops,
}));

import ExtensionsView from "../ExtensionsView.vue";

const pkg = (name: string) => `eu.kanade.tachiyomi.animeextension.${name}`;

const aspenanime = installed(makeExtension({ pkgName: pkg("en.aspenanime"), name: "Aspen Anime" }));
const flv = makeExtension({ pkgName: pkg("es.amberanime"), name: "Amber Anime", lang: "es" });
const hentai = makeExtension({ pkgName: pkg("en.hx"), name: "HX", contentWarning: "NSFW" });
const alderanime = makeExtension({
  pkgName: pkg("all.alderanime"),
  name: "Alder Anime",
  lang: "all",
});
const outdated = installed(
  makeExtension({ pkgName: pkg("en.outdated"), name: "Outdated", hasUpdate: true }),
);
const untrusted = installed(makeExtension({ pkgName: pkg("en.stranger"), name: "Stranger" }), {
  isTrusted: false,
  isLoaded: false,
  signatureHash: "deadbeef".repeat(8),
});
const garnet = installed(makeExtension({ pkgName: pkg("en.garnet"), name: "Garnet" }), {
  compatIssues: [
    {
      kind: "MISSING_CLASS",
      target: "android.webkit.WebView",
      origin: "STATIC",
      context: "a.b.C",
      count: "1",
    },
  ],
});
// upstream's built-in Local source has a fake extension row
const local = makeExtension({ pkgName: LOCAL_SOURCE_PKG, name: "Local Source fake extension" });

let list: Extension[];
let pinia: Pinia;
let queryClient: QueryClient;
let wrapper: VueWrapper;

async function mountExtensions() {
  wrapper = mountView(ExtensionsView, { pinia, queryClient });
  await flushPromises();
}

const names = () => wrapper.findAll('[data-testid="extension-row"] .name').map((n) => n.text());
const row = (p: string) => wrapper.find(`[data-testid="extension-row"][data-pkg="${p}"]`);
const tab = (key: string) => wrapper.find(`[data-tab="${key}"]`);

/** Reka's tabs change on mousedown (a pointer press), not on click. */
async function openTab(key: string) {
  await tab(key).trigger("mousedown", { button: 0 });
  await flushPromises();
}

beforeEach(() => {
  localStorage.clear();
  pinia = createPinia();
  setActivePinia(pinia);
  queryClient = createQueryClient();
  setBackendReady();
  list = [aspenanime, flv, hentai, alderanime, outdated, untrusted, garnet, local];
  ops.fetchExtensions.mockImplementation(async () => list);
  ops.fetchExtensionStores.mockResolvedValue([
    makeStore({ indexUrl: ANIME_STORE_URL, name: "Yarrow Anime", type: "ANIME" }),
  ]);
});

afterEach(() => {
  wrapper.unmount();
  queryClient.clear();
  vi.clearAllMocks();
  localStorage.clear();
});

describe("ExtensionsView", () => {
  it("splits the current kind's extensions into Available, Installed and Updates", async () => {
    await mountExtensions();

    expect(ops.fetchExtensions).toHaveBeenCalledWith("anime", expect.anything());
    // 18+ is hidden by default; the Local source's fake extension never shows
    expect(names()).toEqual(["Alder Anime", "Amber Anime"]);
    expect(tab("available").text()).toBe("Available 2");
    expect(tab("installed").text()).toBe("Installed 4");
    expect(tab("updates").text()).toBe("Updates 1");

    await openTab("installed");
    // what needs attention first: untrusted, then updatable
    expect(names()).toEqual(["Stranger", "Outdated", "Aspen Anime", "Garnet"]);
    expect(row(untrusted.pkgName).find('[data-testid="badge-untrusted"]').exists()).toBe(true);
    expect(row(untrusted.pkgName).find('[data-action="trust"]').exists()).toBe(true);
    expect(row(aspenanime.pkgName).find('[data-action="trust"]').exists()).toBe(false);
    expect(row(aspenanime.pkgName).text()).toContain("Yarrow Anime");
    expect(row(garnet.pkgName).find('[data-action="compat-issues"]').text()).toBe("1 API gap");

    await openTab("updates");
    expect(names()).toEqual(["Outdated"]);
    expect(row(outdated.pkgName).find('[data-action="update"]').exists()).toBe(true);
  });

  it("searches, filters by language and shows 18+ on request", async () => {
    await mountExtensions();

    await wrapper.find('[data-testid="extension-search"]').setValue("amber");
    expect(names()).toEqual(["Amber Anime"]);
    await wrapper.find('[data-testid="extension-search"]').setValue("alderanime");
    expect(names()).toEqual(["Alder Anime"]); // by package name too
    await wrapper.find('[data-testid="extension-search"]').setValue("");

    const lang = wrapper.find('[data-testid="extension-lang"]');
    expect(lang.findAll("option").map((o) => o.text())).toEqual([
      "Any language",
      "EN",
      "ES",
      "Multi-language",
    ]);
    await lang.setValue("es");
    expect(names()).toEqual(["Amber Anime"]);
    await lang.setValue("");

    await wrapper.find('[data-testid="extension-nsfw"]').trigger("click");
    await flushPromises();
    expect(names()).toEqual(["Alder Anime", "Amber Anime", "HX"]);
    expect(localStorage.getItem("madoyomi.showNsfw")).toBe("true");

    await wrapper.find('[data-testid="extension-search"]').setValue("nothing like it");
    expect(wrapper.find('[data-testid="extensions-none"]').text()).toBe("Nothing matches here.");
  });

  it("shows the install steps from the events store, and a failed step's reason", async () => {
    await mountExtensions();
    const events = useEventsStore();

    events.recordInstall({
      pkgName: flv.pkgName,
      type: "ANIME",
      state: "CONVERTING",
      errorCode: null,
      message: null,
    });
    await flushPromises();
    expect(row(flv.pkgName).find('[data-testid="extension-step"]').text()).toContain("Converting…");

    events.recordInstall({
      pkgName: flv.pkgName,
      type: "ANIME",
      state: "FAILED",
      errorCode: "SIGNATURE_INVALID",
      message: "APK signature verification failed",
    });
    await flushPromises();
    const error = row(flv.pkgName).find('[data-testid="extension-error"]').text();
    expect(error).toContain("SIGNATURE_INVALID");
    expect(error).toContain("isn't properly signed");
    expect(error).toContain("APK signature verification failed");
  });

  it("installs, shows the action while it runs, and refetches the list", async () => {
    let finish!: (e: Extension) => void;
    ops.updateExtension.mockImplementation(
      () => new Promise<Extension>((resolve) => (finish = resolve)),
    );
    await mountExtensions();

    await row(flv.pkgName).find('[data-action="install"]').trigger("click");
    await flushPromises();
    expect(ops.updateExtension).toHaveBeenCalledExactlyOnceWith(flv.pkgName, "install");
    expect(row(flv.pkgName).find('[data-testid="extension-step"]').text()).toContain("Starting…");
    expect(row(flv.pkgName).find('[data-action="install"]').attributes("disabled")).toBeDefined();

    list = list.map((e) => (e.pkgName === flv.pkgName ? installed(flv) : e));
    finish(installed(flv));
    await flushPromises();

    expect(ops.fetchExtensions).toHaveBeenCalledTimes(2);
    expect(names()).toEqual(["Alder Anime"]);
    expect(document.body.querySelector('[data-testid="trust-dialog"]')).toBeNull();
  });

  it("shows why an install failed", async () => {
    ops.updateExtension.mockRejectedValue(
      new ApiError({ kind: "graphql", code: "INSTALL_FAILED", message: "dex2jar failed" }),
    );
    await mountExtensions();

    await row(flv.pkgName).find('[data-action="install"]').trigger("click");
    await flushPromises();

    const error = row(flv.pkgName).find('[data-testid="extension-error"]').text();
    expect(error).toContain("INSTALL_FAILED");
    expect(error).toContain("couldn't be installed");
    expect(error).toContain("dex2jar failed");
  });

  it("opens the trust prompt from an untrusted extension", async () => {
    await mountExtensions();
    await openTab("installed");

    await row(untrusted.pkgName).find('[data-action="trust"]').trigger("click");
    await flushPromises();

    const dialog = document.body.querySelector('[data-testid="trust-dialog"]')!;
    expect(dialog.querySelector('[data-testid="trust-pkg"]')!.textContent).toBe(untrusted.pkgName);
    expect(dialog.querySelector('[data-testid="trust-hash"]')!.textContent).toBe(
      untrusted.signatureHash,
    );
  });

  it("asks for trust right after installing an extension whose certificate isn't trusted", async () => {
    const after = installed(flv, { isTrusted: false, isLoaded: false });
    ops.updateExtension.mockResolvedValue(after);
    await mountExtensions();

    await row(flv.pkgName).find('[data-action="install"]').trigger("click");
    await flushPromises();

    const dialog = document.body.querySelector('[data-testid="trust-dialog"]');
    expect(dialog?.querySelector('[data-testid="trust-pkg"]')?.textContent).toBe(flv.pkgName);
  });

  it("uninstalls without asking", async () => {
    ops.updateExtension.mockResolvedValue(flv);
    await mountExtensions();
    await openTab("installed");

    await row(aspenanime.pkgName).find('[data-action="uninstall"]').trigger("click");
    await flushPromises();

    expect(ops.updateExtension).toHaveBeenCalledExactlyOnceWith(aspenanime.pkgName, "uninstall");
  });

  it("points to the tab where the search finds something", async () => {
    await mountExtensions();

    await wrapper.find('[data-testid="extension-search"]').setValue("aspenanime");
    const none = wrapper.find('[data-testid="extensions-none"]');
    expect(none.text()).toBe("Nothing matches here. 1 under Installed");

    await none.find('[data-action="show-installed"]').trigger("click");
    await flushPromises();
    expect(names()).toEqual(["Aspen Anime"]);
  });

  it("starts the search over when the kind changes", async () => {
    await mountExtensions();
    await wrapper.find('[data-testid="extension-search"]').setValue("flv");

    useMediaKindStore().set("manga");
    await flushPromises();

    expect(ops.fetchExtensions).toHaveBeenLastCalledWith("manga", expect.anything());
    expect(
      (wrapper.find('[data-testid="extension-search"]').element as HTMLInputElement).value,
    ).toBe("");
  });

  it("points to Repos when there is no repo of the kind", async () => {
    list = [];
    ops.fetchExtensionStores.mockResolvedValue([]);
    await mountExtensions();

    expect(wrapper.find('[data-testid="extensions-empty"]').text()).toContain("add a repo");
  });

  describe("questions before an install or update", () => {
    const dialog = () => document.body.querySelector<HTMLElement>('[data-testid="risk-dialog"]');
    const button = (action: string) =>
      dialog()!.querySelector<HTMLButtonElement>(`[data-action="${action}"]`)!;
    const press = async (action: string) => {
      button(action).click();
      await flushPromises();
    };
    const risky = (refused = false) =>
      new ApiError({
        kind: "graphql",
        code: "RISKY_EXTENSION",
        message: "unusual code",
        details: {
          pkgName: flv.pkgName,
          findings: ["STARTS_PROGRAMS", "SOMETHING_NEW"],
          fileHash: "f1",
          refused,
        },
      });
    const install = async () => {
      await row(flv.pkgName).find('[data-action="install"]').trigger("click");
      await flushPromises();
    };

    it("names what the scan found, and installs only after the user's yes to that file", async () => {
      ops.updateExtension.mockRejectedValueOnce(risky()).mockResolvedValueOnce(installed(flv));
      await mountExtensions();
      await install();

      expect(dialog()!.textContent).toContain("Install Amber Anime?");
      const findings = dialog()!.querySelector('[data-testid="findings"]')!.textContent!;
      expect(findings).toContain("start other programs");
      expect(findings).toContain("SOMETHING_NEW");
      expect(dialog()!.textContent).toContain("Why refuse it?");
      expect(button("safe").textContent).toContain("Refuse");
      expect(button("safe").classList).toContain("btn-accent");
      expect(document.activeElement).toBe(button("safe"));
      expect(button("risky").textContent).toContain("Not recommended");

      await press("risky");
      expect(ops.updateExtension).toHaveBeenLastCalledWith(flv.pkgName, "install", {
        riskyFile: "f1",
      });
      expect(dialog()).toBeNull();
      expect(ops.setRefuseRisky).not.toHaveBeenCalled();
    });

    it("refuses, and from then on without asking when ticked", async () => {
      ops.updateExtension.mockRejectedValue(risky());
      ops.setRefuseRisky.mockResolvedValue(true);
      await mountExtensions();
      await install();

      dialog()!.querySelector<HTMLInputElement>('[data-testid="always-refuse"]')!.click();
      await flushPromises();
      expect(button("risky").disabled).toBe(true);
      await press("safe");
      expect(ops.setRefuseRisky).toHaveBeenCalledExactlyOnceWith(true);
      expect(ops.updateExtension).toHaveBeenCalledOnce();
      expect(row(flv.pkgName).find('[data-testid="extension-error"]').text()).toContain(
        "it wasn't installed",
      );
    });

    it("doesn't ask when the setting refuses", async () => {
      ops.updateExtension.mockRejectedValue(risky(true));
      await mountExtensions();
      await install();
      expect(dialog()).toBeNull();
      expect(row(flv.pkgName).find('[data-testid="extension-error"]').exists()).toBe(true);
    });

    it("shows both repos and certificates before an update from another repo", async () => {
      const offered = {
        ...outdated,
        signatureHash: "aa".repeat(32),
        updateOffer: {
          indexUrl: "https://example.org/other/index.pb",
          repoName: "Juniper",
          signatureHash: "bb".repeat(32),
          versionName: "14.9",
        },
      };
      list = [offered];
      ops.updateExtension.mockResolvedValue(offered);
      await mountExtensions();
      await openTab("updates");
      expect(row(offered.pkgName).find('[data-testid="badge-offer"]').exists()).toBe(true);
      const update = async () => {
        await row(offered.pkgName).find('[data-action="update"]').trigger("click");
        await flushPromises();
      };

      await update();
      const repos = dialog()!.querySelector('[data-testid="question-repos"]')!.textContent!;
      for (const s of ["Yarrow Anime", "aa".repeat(32), "Juniper", "bb".repeat(32)]) {
        expect(repos).toContain(s);
      }
      expect(dialog()!.textContent).toContain("14.9");
      await press("safe");
      expect(ops.updateExtension).not.toHaveBeenCalled();

      await update();
      await press("risky");
      expect(ops.updateExtension).toHaveBeenCalledExactlyOnceWith(offered.pkgName, "update", {
        moveTo: { indexUrl: offered.updateOffer.indexUrl, signatureHash: "bb".repeat(32) },
      });
    });

    it("asks about an update signed by someone else, and keeps earlier answers", async () => {
      ops.updateExtension
        .mockRejectedValueOnce(
          new ApiError({
            kind: "graphql",
            code: "SIGNATURE_CHANGED",
            message: "another certificate",
            details: { oldHash: "a1", newHash: "b2", trusted: true },
          }),
        )
        .mockRejectedValueOnce(risky())
        .mockResolvedValueOnce(outdated);
      await mountExtensions();
      await openTab("updates");
      await row(outdated.pkgName).find('[data-action="update"]').trigger("click");
      await flushPromises();
      expect(dialog()!.textContent).toContain("Update Outdated from someone else?");
      await press("risky");
      const moveTo = { indexUrl: ANIME_STORE_URL, signatureHash: "b2" };
      expect(ops.updateExtension).toHaveBeenLastCalledWith(outdated.pkgName, "update", { moveTo });

      await press("risky");
      expect(ops.updateExtension).toHaveBeenLastCalledWith(outdated.pkgName, "update", {
        moveTo,
        riskyFile: "f1",
      });
    });
  });
});
