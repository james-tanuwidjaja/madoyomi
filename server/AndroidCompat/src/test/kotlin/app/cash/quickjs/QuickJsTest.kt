package app.cash.quickjs

import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

/** [QuickJs.set]: a script can call the methods of the interface the extension names, and nothing else of the object. */
class QuickJsTest {
    interface Bridge {
        fun greet(name: String?): String

        fun add(
            a: Int,
            b: Double,
        ): Double

        fun words(): Array<String>

        fun any(value: Any?): String

        fun log(message: String)
    }

    interface Overloaded {
        fun a(x: Int)

        fun a(x: String)
    }

    private class Impl : Bridge {
        val logged = mutableListOf<String>()

        @JvmField
        val field = "field"

        override fun greet(name: String?) = "hello $name"

        override fun add(
            a: Int,
            b: Double,
        ) = a + b

        override fun words() = arrayOf("a", "b")

        override fun any(value: Any?) = if (value is Array<*>) value.joinToString("+") else "$value (${value?.javaClass?.simpleName})"

        override fun log(message: String) {
            logged += message
        }

        fun other() = "other"
    }

    private val bridge = Impl()

    private fun <T> js(block: (QuickJs) -> T): T =
        QuickJs.create().use {
            it.set("bridge", Bridge::class.java, bridge)
            block(it)
        }

    @Test
    fun `the interface's methods take and return plain values`() =
        js {
            assertEquals("hello world", it.evaluate("bridge.greet('world')"))
            assertEquals("hello null", it.evaluate("bridge.greet(null)"))
            assertEquals("hello null", it.evaluate("bridge.greet()"))
            assertEquals("3.5", it.evaluate("String(bridge.add(1, 2.5))"))
            assertEquals("a-b", it.evaluate("bridge.words().join ? bridge.words().join('-') : Array.from(bridge.words()).join('-')"))
            assertEquals("x (String)", it.evaluate("bridge.any('x')"))
            assertEquals("1+true", it.evaluate("bridge.any([1, true])"))
            it.evaluate("bridge.log('one'); var f = bridge.log; f('two')")
            assertEquals(listOf("one", "two"), bridge.logged)
        }

    @Test
    fun `nothing else of the object is there`() =
        js {
            for (name in listOf("other", "field", "getClass", "hashCode", "notify", "class", "getLogged")) {
                assertEquals("undefined", it.evaluate("typeof bridge['$name']"), name)
            }
            assertEquals("add,any,greet,log,words", it.evaluate("Object.keys(bridge).sort().join()"))
            assertEquals("undefined", it.evaluate("typeof Java"))
            // a method can't be replaced either
            runCatching { it.evaluate("bridge.greet = function () { return 'x' }") }
            assertEquals("hello a", it.evaluate("bridge.greet('a')"))
        }

    @Test
    fun `only an interface that the object implements can be bound, without overloads`() {
        QuickJs.create().use {
            assertFailsWith<UnsupportedOperationException> { it.set("x", Impl::class.java, bridge) }
            assertFailsWith<UnsupportedOperationException> {
                it.set(
                    "x",
                    Overloaded::class.java,
                    object : Overloaded {
                        override fun a(x: Int) = Unit

                        override fun a(x: String) = Unit
                    },
                )
            }
        }
    }

    @Test
    fun `results are converted as before`() =
        js {
            assertEquals(3, it.evaluate("1 + 2"))
            assertEquals("ab", it.evaluate("'a' + 'b'"))
            assertEquals(true, it.evaluate("true"))
            assertContentEquals(intArrayOf(1, 2), it.evaluate("[1, 2]") as? IntArray ?: intArrayOf())
        }
}
