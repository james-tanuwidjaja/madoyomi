// A stand-in for the Tauri shell, injected into the page before the app loads (Playwright's addInitScript), so the
// app in a browser runs as it does in the installed app: `isTauri()` is true, the backend's status and address come
// from `get_backend_status`/`get_backend_info` (pointing at the mock server), and Settings shows the shell's rows
// (the version, app updates, closing the window, folders). Every other command answers null.
// `__shellEvent(name)` in the page sends it an event of the shell.

/** Runs in the page: `cfg` is JSON (see capture.mjs). */
export function tauriShim(cfg) {
  let nextId = 1;
  const callbacks = new Map();
  const listeners = [];
  let updateSettings = { ...cfg.appUpdate.settings };

  window.isTauri = true;
  window.__shellEvent = (event) => {
    for (const l of listeners.filter((x) => x.event === event))
      callbacks.get(l.handler)?.({ event, id: l.handler, payload: null });
  };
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
        case "get_background_settings":
          return { keepRunning: false, startWithWindows: false };
        case "plugin:event|listen":
          listeners.push({ event: args.event, handler: args.handler });
          return nextId++;
        default:
          return null;
      }
    },
  };
}
