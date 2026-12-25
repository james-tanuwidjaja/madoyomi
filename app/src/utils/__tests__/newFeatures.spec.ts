import { describe, expect, it } from "vitest";
import { createMemoryHistory } from "vue-router";
import { createAppRouter } from "../../router";
import { NEW_FEATURES } from "../newFeatures";

/* The list itself. That each one in Settings has its NewBadge there is in SettingsView.spec.ts. */
describe("NEW_FEATURES", () => {
  it("has an id of its own for each, and one short line", () => {
    const ids = NEW_FEATURES.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const f of NEW_FEATURES) {
      expect(f.title.length, f.id).toBeLessThanOrEqual(40);
      expect(f.text.length, f.id).toBeLessThanOrEqual(90);
    }
  });

  it("leads to pages of the app", () => {
    const router = createAppRouter(createMemoryHistory());
    for (const f of NEW_FEATURES) {
      expect(router.resolve(f.to).name, f.to).not.toBe("not-found");
    }
  });
});
