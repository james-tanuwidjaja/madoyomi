package suwayomi.tachidesk

import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import madoyomi.core.webview.BrowserDownload
import org.junit.jupiter.api.Assumptions
import org.koin.core.context.startKoin
import org.koin.core.context.stopKoin
import org.koin.core.error.KoinApplicationAlreadyStartedException
import org.koin.dsl.module
import suwayomi.tachidesk.server.generated.BuildConfig
import suwayomi.tachidesk.server.util.CEFManager
import java.nio.file.Files
import kotlin.io.path.ExperimentalPathApi
import kotlin.io.path.deleteRecursively
import kotlin.io.path.div
import kotlin.test.Test
import kotlin.test.assertTrue

@OptIn(ExperimentalPathApi::class)
class CefTest {
    @Test
    fun downloadedJbrIsValidForJcef() =
        runTest {
            // Madoyomi: only the platform with a known file (BrowserDownload)
            Assumptions.assumeTrue(BrowserDownload.of(BuildConfig.JCEF_JBR_RELEASE) != null)
            val tempDownload = Files.createTempDirectory("kcef")
            val module =
                module {
                    single {
                        Json {
                            ignoreUnknownKeys = true
                            explicitNulls = false
                        }
                    }
                }

            // If another test class has already started the shared Koin app, it provides the same Json
            // binding; only start (and later stop) a minimal app when none is running
            val startedKoinHere =
                try {
                    startKoin {
                        modules(module)
                    }
                    true
                } catch (_: KoinApplicationAlreadyStartedException) {
                    false
                }

            try {
                CEFManager.downloadRelease(tempDownload)
                assertTrue { CEFManager.isInstallationValid(tempDownload / "release") }
            } finally {
                tempDownload.deleteRecursively()
                if (startedKoinHere) {
                    stopKoin()
                }
            }
        }
}
