package suwayomi.tachidesk.server.database.migration

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

// Madoyomi migration: see server/UPSTREAM.md "Database migrations" (numbering, idempotency).

import de.neonew.exposed.migrations.Migration
import madoyomi.core.database.MadoyomiMigration
import org.jetbrains.exposed.v1.core.ReferenceOption
import org.jetbrains.exposed.v1.core.dao.id.IntIdTable
import org.jetbrains.exposed.v1.jdbc.SchemaUtils

/**
 * The reading mode a manga's source states (tachiyomix 1.7's `SManga.readingMode`): `MANGA_READING_MODE`, one row per
 * manga whose source states one: `MANGA` (FK, `CASCADE`, unique) and `READING_MODE` (`RIGHT_TO_LEFT`, `LEFT_TO_RIGHT`,
 * `LONG_STRIP`).
 *
 * Idempotent: `SchemaUtils.create` skips a table that already exists.
 */
@Suppress("ClassName", "unused")
class M0076_MangaReadingMode :
    Migration(),
    MadoyomiMigration {
    // the name Exposed gives upstream's `object MangaTable : IntIdTable()`
    private class MangaTable : IntIdTable("Manga")

    private class MangaReadingModeTable(
        mangaTable: MangaTable,
    ) : IntIdTable("manga_reading_mode") {
        val manga = reference("manga", mangaTable, ReferenceOption.CASCADE).uniqueIndex()
        val readingMode = varchar("reading_mode", 32)
    }

    override fun run() {
        SchemaUtils.create(MangaReadingModeTable(MangaTable()))
    }
}
