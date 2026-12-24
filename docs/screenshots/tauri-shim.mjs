// A stand-in for the Tauri shell, injected into the page before the app loads (Playwright's addInitScript), so the
// app in a browser runs as it does in the installed app: `isTauri()` is true, the backend's status and address come
// from `get_backend_status`/`get_backend_info` (pointing at the mock server), and Settings shows the shell's rows
// (the version, app updates, folders). Every other command answers null.

/** Runs in the page: `cfg` is JSON (see capture.mjs). */
export function tauriShim(cfg) {
  let nextId = 1;
  const callbacks = new Map();
  let updateSettings = { ...cfg.appUpdate.settings };

  window.isTauri = true;
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
  window.__TAURI_INTERNALS__ = {
    metadata: {
      currentWindow: { label: "main" },
      currentWebview: { windowLabel: "main", label: "main" },
    },
    plugins: {},
    transformCallback(fn) {
      const id = nextId++;
      callbacks.set(id, fn);
      return id;
    },
    unregisterCallback(id) {
      callbacks.delete(id);
    },
    convertFileSrc: (path) => path,
    async invoke(cmd, args) {
      switch (cmd) {
        case "get_backend_status":
          return cfg.status;
        case "get_backend_info":
          return cfg.info;
        case "get_app_update_settings":
          return updateSettings;
        case "plugin:app|version":
          return updateSettings.currentVersion;
        case "set_app_update_check":
          updateSettings = { ...updateSettings, checkOnStart: Boolean(args?.checkOnStart) };
          return updateSettings;
        case "skip_app_update":
          updateSettings = { ...updateSettings, skippedVersion: args?.version ?? null };
          return updateSettings;
        case "check_app_update":
          return cfg.appUpdate.outcome;
        case "plugin:event|listen":
          return nextId++;
        default:
          return null;
      }
    },
  };
}
