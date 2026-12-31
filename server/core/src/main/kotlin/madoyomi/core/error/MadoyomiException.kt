package madoyomi.core.error

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

/**
 * Stable error codes clients can branch on: GraphQL `errors[].extensions.code` and the `code` of a REST error body
 * (see [ErrorClassifier]). [httpStatus] is the status a REST endpoint answers with.
 */
enum class ErrorCode(
    val httpStatus: Int,
) {
    /** A repo index could not be downloaded. */
    REPO_FETCH_FAILED(424),

    /** A repo index is not in the expected format (or not an index at all). */
    REPO_FORMAT_MISMATCH(422),

    /** A repo's packages are not of the repo type it was added as. */
    REPO_TYPE_MISMATCH(422),

    NOT_FOUND(404),

    /** An extension APK has no valid signature (apksig), or is not an APK at all. */
    SIGNATURE_INVALID(422),

    /**
     * An update is signed by a different certificate than the installed version, which is kept (`details.trusted`: the
     * new one is trusted, so the user can agree to it), or a backup's repo names another signing key than in the backup
     * (it isn't added).
     */
    SIGNATURE_CHANGED(409),

    /** The extension's signing certificate is not trusted, so its code may not run. */
    UNTRUSTED(403),

    /** An APK is not what the repo listed: another package, version code or extension kind. */
    PACKAGE_MISMATCH(422),

    /**
     * The extension's code does something a normal extension has no use for (`details.findings`): the user decides
     * (`details.fileHash` names the file to accept), unless the settings refuse such extensions (`details.refused`).
     */
    RISKY_EXTENSION(409),

    /** A repo to add is at a plain http address: the user decides. */
    HTTP_REPO(409),

    /**
     * A source gave addresses for a video (`details.video`) or its tracks (`details.tracks`) that aren't web addresses:
     * the user decides.
     */
    NOT_A_WEB_ADDRESS(409),

    /** An install, update or uninstall could not be done (already installed, no update, no APK URL, …). */
    INSTALL_FAILED(409),

    /** A source (extension) request failed: the site answered with an HTTP error or could not be reached. */
    SOURCE_FAILED(424),

    /**
     * A trusted extension could not be instantiated: its class is missing or not a source, its constructor threw, or
     * it references an API the host lacks (`details.cause`, and the missing class or member in `details.missing`).
     */
    LOAD_FAILED(500),

    /**
     * A loaded extension called an API the host doesn't provide: a missing class or member, an unimplemented abstract
     * method, or an Android stub that only throws "Stub!" (`details.kind`, `details.missing`, `details.pkgName`; the
     * issue is recorded in the extension's compat log). 501: the host doesn't implement what the extension needs.
     */
    EXTENSION_INCOMPATIBLE(501),

    /**
     * A source needs the hidden browser (`madoyomi.core.webview.SourceBrowser`), which is off or couldn't be set up:
     * the app offers to download it.
     */
    BROWSER_NEEDED(503),

    /** mpv was not found (`details.path` and `details.origin` for a configured path that isn't there). */
    PLAYER_NOT_FOUND(503),

    /** mpv could not be started, or a playback session failed (`details.cause`). */
    PLAYER_FAILED(500),

    /**
     * The downloads folder isn't there (an unplugged drive, `details.path`): downloaded chapters and episodes can't be
     * read or played from it until it is back or another folder is chosen.
     */
    DOWNLOADS_UNREACHABLE(503),

    /**
     * A folder of the user's own videos isn't there (an unplugged drive), or isn't one of the chosen folders any more:
     * its titles stay in the library and play again once it is back.
     */
    LOCAL_VIDEOS_UNREACHABLE(503),

    /** The request itself is invalid: a GraphQL syntax or validation error, a bad argument. */
    BAD_REQUEST(400),

    /** No valid API token (sidecar), or no logged-in user. */
    UNAUTHORIZED(401),

    /** The user lacks the permission for this operation. */
    FORBIDDEN(403),

    /** Anything unexpected. The message is the exception's message; the stack trace is only in the log. */
    INTERNAL(500),
}

/** An error with a [code], a human-readable [message] and optional structured [details]. */
class MadoyomiException(
    val code: ErrorCode,
    message: String,
    val details: Map<String, Any?> = emptyMap(),
    cause: Throwable? = null,
) : RuntimeException(message, cause)
