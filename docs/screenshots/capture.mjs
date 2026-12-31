// Takes the user guide's content screenshots: the real app (app/, unchanged) in a browser, against the mock backend
// (mock-server.mjs) with made-up data, written to docs/public/screenshots/ as PNGs.
//
//   pnpm screenshots                 every shot
//   pnpm screenshots library reader  only the shots whose names start with these
//
// It starts the mock backend and app/'s Vite dev server itself (app/ needs `pnpm install`). The browser is Microsoft
// Edge (on every Windows 11 PC), or the browser at DOCS_BROWSER (a path). Dark theme, 1280x800, UTC, the clock fixed
// at the mock data's NOW, so a re-run gives the same pictures.
//
// To look at the app another way without touching the guide's pictures: DOCS_SHOTS_DIR (the folder to write to), with
// DOCS_THEME (dark, light), DOCS_COLOR (a colour theme's id) and DOCS_SIZE (the window, 960x600).

import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { NOW, paths, appUpdate } from "./mock-data.mjs";
import { NEW_FEATURES } from "../../app/src/utils/newFeatures.ts";
import { startMockServer } from "./mock-server.mjs";
import { tauriShim } from "./tauri-shim.mjs";
import { shots } from "./shots.mjs";

const appDir = fileURLToPath(new URL("../../app/", import.meta.url));
const outDir = process.env.DOCS_SHOTS_DIR
  ? `${process.env.DOCS_SHOTS_DIR}/`
  : fileURLToPath(new URL("../public/screenshots/", import.meta.url));
const look = {
  "madoyomi.theme": process.env.DOCS_THEME ?? "dark",
  "madoyomi.colorTheme": process.env.DOCS_COLOR ?? "default",
  // not the first start after an update, which opens What's new
  "madoyomi.lastVersion": appUpdate.settings.currentVersion,
  // and its new features seen: no dots or New badges
  "madoyomi.newFeatures": JSON.stringify({
    opened: NEW_FEATURES.map((f) => f.id),
    shown: NEW_FEATURES.map((f) => f.id),
  }),
};
const APP_PORT = Number(process.env.DOCS_APP_PORT ?? 1430);
// Fixed, because Settings shows the backend's address
const MOCK_PORT = Number(process.env.DOCS_MOCK_PORT ?? 4567);
const [width, height] = (process.env.DOCS_SIZE ?? "1280x800").split("x").map(Number);
const VIEWPORT = { width, height };

/** app/'s Vite dev server on APP_PORT; resolves once it answers. */
async function startApp() {
  const args = ["exec", "vite", "--port", String(APP_PORT), "--strictPort"];
  const options = { cwd: appDir, stdio: ["ignore", "pipe", "pipe"] };
  // on Windows pnpm is a .cmd shim that needs the shell, which takes one command line (no args array)
  const child =
    process.platform === "win32"
      ? spawn(["pnpm", ...args].join(" "), { ...options, shell: true })
      : spawn("pnpm", args, options);
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  const url = `http://localhost:${APP_PORT}`;
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) throw new Error(`app/'s dev server exited:\n${log}`);
    try {
      if ((await fetch(url)).ok) return { url, child };
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  child.kill();
  throw new Error(`app/'s dev server didn't start on ${url}:\n${log}`);
}

function stop(child) {
  if (process.platform === "win32") spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"]);
  else child.kill();
}

/**
 * Dates and numbers in `locale` where the app gives none: Edge on Windows formats those by the PC's
 * region settings, whatever the context's locale, so the shots would differ from PC to PC.
 */
function pinLocale(locale) {
  const withLocale = (fn) =>
    function (locales, ...rest) {
      return fn.call(this, locales ?? locale, ...rest);
    };
  for (const name of ["toLocaleString", "toLocaleDateString", "toLocaleTimeString"])
    Date.prototype[name] = withLocale(Date.prototype[name]);
  Number.prototype.toLocaleString = withLocale(Number.prototype.toLocaleString);
  for (const name of ["DateTimeFormat", "NumberFormat"]) {
    const Original = Intl[name];
    const Pinned = function (locales, options) {
      return new Original(locales ?? locale, options);
    };
    Pinned.prototype = Original.prototype;
    Pinned.supportedLocalesOf = Original.supportedLocalesOf;
    Intl[name] = Pinned;
  }
}

function shellConfig(backend, shot) {
  return {
    info: { baseUrl: backend.url, token: backend.token },
    status: {
      seq: 1,
      state: "healthy",
      attempt: 1,
      elapsedMs: 4200,
      slow: false,
      baseUrl: backend.url,
      pid: 4242,
      serverVersion: appUpdate.settings.currentVersion,
      error: null,
      exitCode: null,
      retryInMs: null,
      dataDir: paths.data,
      logDir: paths.logs,
      recentCrashes: 0,
      crashCount: 0,
      crashAlert: false,
      ...shot.status,
    },
    appUpdate: {
      settings: appUpdate.settings,
      outcome: shot.update ?? {
        result: "upToDate",
        currentVersion: appUpdate.settings.currentVersion,
      },
    },
  };
}

async function main() {
  const only = process.argv.slice(2);
  const todo = shots.filter((s) => only.length === 0 || only.some((o) => s.name.startsWith(o)));
  if (todo.length === 0) throw new Error(`no shot matches ${only.join(", ")}`);
  await mkdir(outDir, { recursive: true });

  const backend = await startMockServer({ port: MOCK_PORT });
  const app = await startApp();
  const browser = await chromium.launch(
    process.env.DOCS_BROWSER ? { executablePath: process.env.DOCS_BROWSER } : { channel: "msedge" },
  );
  const setState = (s) =>
    fetch(`${backend.url}/__mock/state`, { method: "POST", body: JSON.stringify(s) });

  let failed = 0;
  try {
    for (const shot of todo) {
      await setState({
        playing: null,
        updating: false,
        empty: false,
        tachibk: false,
        localVideos: false,
        unusual: false,
        ...shot.state,
      });
      const context = await browser.newContext({
        viewport: shot.viewport ?? VIEWPORT,
        deviceScaleFactor: 1,
        colorScheme: "dark",
        locale: "en-US",
        timezoneId: "UTC",
        reducedMotion: "reduce",
      });
      await context.addInitScript(tauriShim, shellConfig(backend, shot));
      await context.addInitScript(pinLocale, "en-US");
      await context.addInitScript(
        (storage) => {
          if (sessionStorage.getItem("docs-seeded")) return;
          sessionStorage.setItem("docs-seeded", "1");
          localStorage.clear();
          for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v);
        },
        { ...look, ...shot.storage },
      );
      const page = await context.newPage();
      await page.clock.setFixedTime(NOW);
      page.on("pageerror", (e) => console.warn(`  [${shot.name}] page error: ${e.message}`));
      try {
        await page.goto(app.url + shot.path);
        await page
          .locator(shot.ready ?? "main")
          .first()
          .waitFor({ state: "visible", timeout: 15000 });
        // Covers, icons and fonts loaded; no spinner left
        await page.waitForLoadState("networkidle");
        if (shot.setup) await shot.setup(page, { backendUrl: backend.url });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(shot.settle ?? 300);
        const options = {
          path: `${outDir}${shot.name}.png`,
          animations: "disabled",
          caret: "hide",
        };
        if (shot.clip) await page.screenshot({ ...options, clip: await shot.clip(page) });
        else if (shot.element) await page.locator(shot.element).first().screenshot(options);
        else await page.screenshot(options);
        console.log(`ok   ${shot.name}`);
      } catch (e) {
        failed++;
        console.error(`FAIL ${shot.name}: ${e.message.split("\n")[0]}`);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
    stop(app.child);
    await backend.close();
  }
  if (failed) {
    console.error(`${failed} of ${todo.length} shots failed`);
    process.exit(1);
  }
  console.log(`${todo.length} shots in ${outDir}`);
}

await main();
