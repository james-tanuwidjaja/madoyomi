package madoyomi.core.extension

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import io.github.oshai.kotlinlogging.KotlinLogging
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import suwayomi.tachidesk.server.ApplicationDirs
import uy.kohesive.injekt.injectLazy
import java.io.File
import java.nio.file.AtomicMoveNotSupportedException
import java.nio.file.Files
import java.nio.file.StandardCopyOption

/** What happens with an extension whose code [madoyomi.exthost.ExtensionScan] flags (Settings, Sources). */
@Serializable
data class ExtensionSafetySettings(
    /** Refused without asking. Off by default: the user is asked each time. */
    val refuseRisky: Boolean = false,
)

/**
 * Where the [ExtensionSafetySettings] live: `<data dir>/extension-safety.json`. A missing or unreadable file is the
 * defaults. It isn't part of a backup, so restoring one never changes it.
 */
object ExtensionSafetyStore {
    private val logger = KotlinLogging.logger {}
    private val applicationDirs: ApplicationDirs by injectLazy()
    private val json =
        Json {
            ignoreUnknownKeys = true
            encodeDefaults = true
            prettyPrint = true
            coerceInputValues = true
        }

    const val FILE_NAME = "extension-safety.json"

    private fun file() = File(applicationDirs.dataRoot, FILE_NAME)

    @Synchronized
    fun current(): ExtensionSafetySettings {
        val file = file()
        if (!file.isFile) return ExtensionSafetySettings()
        return runCatching { json.decodeFromString(ExtensionSafetySettings.serializer(), file.readText(Charsets.UTF_8)) }
            .onFailure { logger.warn(it) { "could not read ${file.path}; using the default extension settings" } }
            .getOrDefault(ExtensionSafetySettings())
    }

    @Synchronized
    fun set(settings: ExtensionSafetySettings): ExtensionSafetySettings {
        val file = file()
        file.parentFile?.mkdirs()
        val tmp = File(file.parentFile, "${file.name}.tmp")
        tmp.writeText(json.encodeToString(ExtensionSafetySettings.serializer(), settings) + "\n", Charsets.UTF_8)
        try {
            Files.move(tmp.toPath(), file.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
        } catch (_: AtomicMoveNotSupportedException) {
            Files.move(tmp.toPath(), file.toPath(), StandardCopyOption.REPLACE_EXISTING)
        }
        return settings
    }
}
