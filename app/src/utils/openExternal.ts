import { isTauri } from "@tauri-apps/api/core";

/** Opens a web page in the user's browser: through the shell in the app, in a new tab in a plain browser (dev). */
export async function openExternal(url: string) {
  if (!isTauri()) {
    window.open(url, "_blank", "noopener");
    return;
  }
  const { openUrl } = await import("@tauri-apps/plugin-opener");
  await openUrl(url);
}
