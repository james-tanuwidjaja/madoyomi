package madoyomi.core.reader

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import eu.kanade.tachiyomi.source.model.SManga
import org.jetbrains.exposed.v1.core.ReferenceOption
import org.jetbrains.exposed.v1.core.dao.id.IntIdTable
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.update
import suwayomi.tachidesk.manga.model.table.MangaTable
import suwayomi.tachidesk.server.database.dbTransaction

/** How a manga's source says it is read (tachiyomix 1.7's `SManga.ReadingMode`). */
enum class SourceReadingMode {
    RIGHT_TO_LEFT,
    LEFT_TO_RIGHT,
    LONG_STRIP,
    ;

    companion object {
        fun of(mode: SManga.ReadingMode): SourceReadingMode =
            when (mode) {
                SManga.ReadingMode.RightToLeft -> RIGHT_TO_LEFT
                SManga.ReadingMode.LeftToRight -> LEFT_TO_RIGHT
                SManga.ReadingMode.LongStrip -> LONG_STRIP
            }
    }
}

/** The reading mode a manga's source states (M0076): one row per manga whose source states one. */
object MangaReadingModeTable : IntIdTable("manga_reading_mode") {
    val manga = reference("manga", MangaTable, ReferenceOption.CASCADE).uniqueIndex()
    val readingMode = enumerationByName<SourceReadingMode>("reading_mode", 32)
}

/**
 * Keeps what a manga's source says about how it is read, as of the last fetch of its details, for the reader's mode and
 * direction. Most sources state nothing (every one built against an API before 1.7).
 */
object MangaReadingModes {
    /** After a fetch of the details: [mode] is kept, and null (the source states none, or none any more) clears it. */
    fun save(
        mangaId: Int,
        mode: SManga.ReadingMode?,
    ) {
        val stated = mode?.let(SourceReadingMode::of)
        dbTransaction {
            if (stated == null) {
                MangaReadingModeTable.deleteWhere { manga eq mangaId }
                return@dbTransaction
            }
            val updated = MangaReadingModeTable.update({ MangaReadingModeTable.manga eq mangaId }) { it[readingMode] = stated }
            if (updated == 0) {
                MangaReadingModeTable.insert {
                    it[manga] = mangaId
                    it[readingMode] = stated
                }
            }
        }
    }

    /** What the source stated, or null. */
    fun of(mangaId: Int): SourceReadingMode? =
        dbTransaction {
            MangaReadingModeTable
                .selectAll()
                .where { MangaReadingModeTable.manga eq mangaId }
                .firstOrNull()
                ?.get(MangaReadingModeTable.readingMode)
        }
}
