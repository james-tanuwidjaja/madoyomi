package xyz.nulldev.androidcompat.webkit

import android.webkit.JavascriptInterface
import kotlin.test.Test
import kotlin.test.assertEquals

/** [JavascriptInterfaces]: Android's rule for what a page may call on a bridge object. */
class JavascriptInterfacesTest {
    open class Base {
        @JavascriptInterface
        fun inherited(x: String) = "inherited $x"

        fun plainInherited() = Unit
    }

    private class Bridge : Base() {
        @JavascriptInterface
        fun marked(x: String) = "marked $x"

        fun plain() = Unit

        @JavascriptInterface
        private fun hidden() = Unit
    }

    @Test
    fun `only public methods marked with JavascriptInterface, inherited ones too`() {
        val methods = JavascriptInterfaces.methodsOf(Bridge()).associateBy { it.name }
        assertEquals(setOf("marked", "inherited"), methods.keys)
        // callable although the class is private
        assertEquals("marked a", methods.getValue("marked").invoke(Bridge(), "a"))
    }

    @Test
    fun `an anonymous object, as extensions write it, works`() {
        val bridge =
            object {
                @JavascriptInterface
                fun passPayload(x: String) = x

                @Suppress("unused")
                fun other() = Unit
            }
        assertEquals(listOf("passPayload"), JavascriptInterfaces.methodsOf(bridge).map { it.name })
    }
}
