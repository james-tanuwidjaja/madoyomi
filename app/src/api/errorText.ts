import { isApiError } from "./client";

/** What the UI says about a failed request: a readable line for the code, plus the server's own message. */
export interface ErrorDescription {
  /** The error code, if the error has one (`REPO_FETCH_FAILED`, `NETWORK`, …). */
  code: string | null;
  /** One readable sentence about what went wrong, or null for a code without one. */
  hint: string | null;
  /** The message the backend (or the client) gave. */
  message: string;
}

/** A readable sentence per error code (server codes from madoyomi.core.error.ErrorCode, client codes from client.ts). */
const HINTS: Record<string, string> = {
  REPO_FETCH_FAILED:
    "Couldn't download the repo's index. Check the URL and your internet connection.",
  REPO_FORMAT_MISMATCH:
    "That URL isn't a repo index Madoyomi can read (index.min.json, repo.json or index.pb).",
  REPO_TYPE_MISMATCH: "The repo's extensions aren't of the kind it was added as.",
  SIGNATURE_INVALID: "The extension's APK isn't properly signed, so it wasn't installed.",
  SIGNATURE_CHANGED:
    "The update is signed by someone else than the version you have, so yours was kept. If you know why, you can uninstall the extension and install it again.",
  RISKY_EXTENSION:
    "Madoyomi found something in this extension's code that a normal one doesn't need, so it wasn't installed.",
  HTTP_REPO: "The repo's address isn't secure (http, not https), so it wasn't added.",
  NOT_A_WEB_ADDRESS:
    "The source gave an address that isn't on the web, so nothing was opened. Play the episode again to decide.",
  UNTRUSTED: "The extension's signing certificate isn't trusted, so it isn't loaded.",
  PACKAGE_MISMATCH: "The downloaded APK doesn't match what the repo lists for it.",
  INSTALL_FAILED: "The extension couldn't be installed, updated or removed.",
  LOAD_FAILED: "The extension was installed but couldn't be loaded.",
  EXTENSION_INCOMPATIBLE: "The extension needs an extension API this version of Madoyomi lacks.",
  BROWSER_NEEDED:
    "This source loads its pages in a hidden browser, which Madoyomi downloads only when you ask. It's also in Settings, Sources.",
  SOURCE_FAILED: "The source's website failed or couldn't be reached.",
  PLAYER_NOT_FOUND:
    "mpv wasn't found. Install mpv and put it on PATH, or set its path in Settings → Player.",
  PLAYER_FAILED: "mpv couldn't be started. The backend's log has the details.",
  DOWNLOADS_UNREACHABLE:
    "The downloads folder isn't reachable. Plug its drive back in, or choose another folder in Settings → Downloads.",
  LOCAL_VIDEOS_UNREACHABLE:
    "The folder of these videos isn't reachable. Plug its drive back in, or change the folder in Settings, Local videos.",
  NOT_FOUND: "It no longer exists on the backend.",
  BAD_REQUEST: "The backend refused the request.",
  UNAUTHORIZED: "The backend refused the app's token.",
  FORBIDDEN: "The backend doesn't allow that.",
  INTERNAL: "Something went wrong inside the backend. Its log has the details.",
  NETWORK: "The backend didn't answer. It may be restarting.",
  BACKEND_UNAVAILABLE: "The backend isn't running right now. It may be restarting.",
  BAD_RESPONSE: "The backend gave an answer the app doesn't understand.",
};

/** For a `SOURCE_FAILED` that the site's Cloudflare check caused. */
const CLOUDFLARE_HINT =
  "The source's website uses Cloudflare to check its visitors, and it didn't let Madoyomi in.";

export function describeCode(code: string | null | undefined): string | null {
  return code ? (HINTS[code] ?? null) : null;
}

export function describeError(e: unknown): ErrorDescription {
  if (isApiError(e)) {
    const reason = (e.details as { reason?: unknown } | null)?.reason;
    const hint =
      e.code === "SOURCE_FAILED" && reason === "CLOUDFLARE"
        ? CLOUDFLARE_HINT
        : describeCode(e.code);
    return { code: e.code, hint, message: e.message };
  }
  return { code: null, hint: null, message: e instanceof Error ? e.message : String(e) };
}
