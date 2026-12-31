import { describe, expect, it } from "vitest";
import tauri from "../../src-tauri/tauri.conf.json";

/** The app's content security policy (tauri.conf.json): what its page may load, run and connect to. */
describe("content security policy", () => {
  const { csp, dangerousDisableAssetCspModification } = tauri.app.security;
  const sources = (directive: keyof typeof csp) => csp[directive].split(" ");

  it("runs only the app's own scripts", () => {
    expect(sources("script-src")).toEqual(["'self'"]);
    expect(sources("default-src")).toEqual(["'self'"]);
    // Tauri may only leave the styles alone (its nonce would turn 'unsafe-inline' off): it adds the hash of
    // index.html's own script to script-src
    expect(dangerousDisableAssetCspModification).toEqual(["style-src"]);
  });

  it("connects to nothing but the app itself and the backend on this PC", () => {
    const hosts = Object.values(csp)
      .flatMap((value) => value.split(" "))
      .filter((source) => source.includes("//"));
    expect(new Set(hosts)).toEqual(
      new Set(["http://127.0.0.1:*", "ws://127.0.0.1:*", "http://ipc.localhost"]),
    );
  });

  it("has no frames, plugins, forms or changed base address", () => {
    for (const directive of ["frame-src", "object-src", "form-action", "base-uri"] as const) {
      expect(csp[directive]).toBe("'none'");
    }
  });
});
