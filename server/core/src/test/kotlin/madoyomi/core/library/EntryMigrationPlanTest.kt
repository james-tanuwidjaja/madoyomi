package madoyomi.core.library

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import madoyomi.core.library.EntryMigration.Change
import madoyomi.core.library.EntryMigration.Item
import kotlin.test.Test
import kotlin.test.assertEquals

/** How a migration matches the old entry's progress to the target's chapters or episodes ([EntryMigration.plan]). */
class EntryMigrationPlanTest {
    private fun plan(
        old: List<Item>,
        target: List<Item>,
        progress: Boolean = true,
        history: Boolean = true,
    ) = EntryMigration.plan(old, target, progress, history)

    @Test
    fun `a matched number carries its mark, bookmark, position and history`() {
        val old =
            listOf(
                Item(1, 1.0, done = true, lastAt = 100),
                Item(2, 2.0, bookmark = true, position = 7, lastAt = 200),
            )
        val target = listOf(Item(11, 1.0), Item(12, 2.0), Item(13, 3.0))
        val result = plan(old, target)
        assertEquals(
            listOf(
                Change(11, done = true, bookmark = false, position = 0, lastAt = 100, matched = true),
                Change(12, done = false, bookmark = true, position = 7, lastAt = 200, matched = true),
            ),
            result.changes,
        )
        assertEquals(2, result.matched)
        assertEquals(1, result.markedDone)
    }

    @Test
    fun `everything at or below the highest finished number is marked, even without a match`() {
        val old = listOf(Item(1, 1.0, done = true), Item(5, 5.0, done = true), Item(6, 6.0))
        val target = listOf(Item(11, 1.0), Item(12, 2.5), Item(13, 5.0), Item(14, 6.0), Item(15, 7.0))
        val result = plan(old, target)
        assertEquals(listOf(11, 12, 13), result.changes.filter { it.done }.map { it.id })
        assertEquals(3, result.markedDone)
        assertEquals(3, result.matched)
    }

    @Test
    fun `nothing the target has is taken away`() {
        val old = listOf(Item(1, 1.0, position = 3, lastAt = 50))
        val target = listOf(Item(11, 1.0, done = true, bookmark = true, position = 9, lastAt = 80), Item(12, 2.0, done = true))
        assertEquals(emptyList(), plan(old, target).changes)
    }

    @Test
    fun `items without a number are left alone, and a finished one has no position carried`() {
        val old = listOf(Item(1, -1.0, done = true), Item(2, 2.0, done = true, position = 12))
        val target = listOf(Item(11, -1.0), Item(12, 2.0))
        val result = plan(old, target)
        assertEquals(listOf(Change(12, done = true, bookmark = false, position = 0, lastAt = 0, matched = true)), result.changes)
    }

    @Test
    fun `when several old items share a number the most advanced counts`() {
        val old = listOf(Item(1, 4.0, position = 2), Item(2, 4.0, position = 15), Item(3, 4.0, position = 5))
        val result = plan(old, listOf(Item(11, 4.0)))
        assertEquals(15L, result.changes.single().position)
    }

    @Test
    fun `progress and history can each be left out`() {
        val old = listOf(Item(1, 1.0, done = true, bookmark = true, lastAt = 100))
        val target = listOf(Item(11, 1.0))
        assertEquals(
            listOf(Change(11, done = false, bookmark = false, position = 0, lastAt = 100, matched = true)),
            plan(old, target, progress = false).changes,
        )
        assertEquals(
            listOf(Change(11, done = true, bookmark = true, position = 0, lastAt = 0, matched = true)),
            plan(old, target, history = false).changes,
        )
        assertEquals(emptyList(), plan(old, target, progress = false, history = false).changes)
    }
}
