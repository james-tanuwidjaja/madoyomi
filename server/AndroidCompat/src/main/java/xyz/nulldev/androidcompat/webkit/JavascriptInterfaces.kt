package xyz.nulldev.androidcompat.webkit

import android.webkit.JavascriptInterface
import java.lang.reflect.Method

/** Which methods of a WebView's bridge object the pages may call (Madoyomi; see server/UPSTREAM.md). */
internal object JavascriptInterfaces {
    /**
     * Android's rule (since API 17): the public methods marked with [JavascriptInterface], inherited ones too. They are
     * callable although the object's class is often private.
     */
    fun methodsOf(obj: Any): List<Method> =
        obj.javaClass.methods
            .filter { it.isAnnotationPresent(JavascriptInterface::class.java) }
            .onEach { it.isAccessible = true }
}
