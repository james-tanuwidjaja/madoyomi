import { describe, expect, it } from "vitest";
import { createMemoryHistory } from "vue-router";

import { createAppRouter } from "../../router";
import { GUIDE_TARGETS, USER_GUIDE_URL, userGuideUrl } from "../userGuide";

/* Help's links into the user guide, checked against the guide's own pages (docs/pages/). */

// TypeScript has no node types here, so node:fs is loaded untyped; Vitest runs with app/ as the working directory
const fs = (await import("node:fs" as string)) as {
  existsSync(path: string): boolean;
  readFileSync(path: string, encoding: "utf8"): string;
};

describe("userGuideUrl", () => {
  it("opens the guide at the page about what is open", () => {
    expect(userGuideUrl({ name: "downloads" })).toBe(
      `${USER_GUIDE_URL}guide/downloads#the-downloads-page`,
    );
    expect(userGuideUrl({ name: "settings" })).toBe(`${USER_GUIDE_URL}guide/app-updates-and-data`);
    expect(userGuideUrl({ name: "settings", hash: "#settings-backup" })).toBe(
      `${USER_GUIDE_URL}guide/backups`,
    );
    expect(userGuideUrl({ name: "not-found" })).toBe(`${USER_GUIDE_URL}guide`);
    expect(userGuideUrl({})).toBe(`${USER_GUIDE_URL}guide`);
  });

  it.each([...new Set(GUIDE_TARGETS)])("%s is in the guide", (target) => {
    const [page, heading] = target.split("#");
    const file = `../docs/pages/${page}.vue`;
    expect(fs.existsSync(file)).toBe(true);
    if (heading) expect(fs.readFileSync(file, "utf8")).toContain(`<Heading id="${heading}"`);
  });

  it("knows every page of the app that has the rail", () => {
    const named = createAppRouter(createMemoryHistory())
      .getRoutes()
      .filter((r) => r.name && r.meta.nav)
      .map((r) => String(r.name));
    expect(named.length).toBeGreaterThan(10);
    for (const name of named) expect(userGuideUrl({ name }), name).toContain("/guide/");
  });
});
