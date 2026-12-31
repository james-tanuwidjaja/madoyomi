package madoyomi.exthost

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import madoyomi.exthost.ExtensionScan.Finding
import org.junit.jupiter.api.io.TempDir
import org.objectweb.asm.ClassWriter
import org.objectweb.asm.Handle
import org.objectweb.asm.MethodVisitor
import org.objectweb.asm.Opcodes
import java.nio.file.Path
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import kotlin.io.path.outputStream
import kotlin.test.Test
import kotlin.test.assertEquals

/** [ExtensionScan] on jars with one method. The classes are only read, never loaded. */
class ExtensionScanTest {
    @TempDir
    lateinit var tmp: Path

    private fun scan(
        superName: String = "java/lang/Object",
        code: MethodVisitor.() -> Unit = {},
    ): Set<Finding> {
        val cw = ClassWriter(0)
        cw.visit(Opcodes.V1_8, Opcodes.ACC_PUBLIC, "t/Probe", null, superName, null)
        cw.visitMethod(Opcodes.ACC_PUBLIC or Opcodes.ACC_STATIC, "run", "()V", null, null).run {
            visitCode()
            code()
            visitInsn(Opcodes.RETURN)
            visitMaxs(9, 9)
            visitEnd()
        }
        cw.visitEnd()
        val jar = tmp.resolve("ext.jar")
        ZipOutputStream(jar.outputStream()).use {
            it.putNextEntry(ZipEntry("t/Probe.class"))
            it.write(cw.toByteArray())
            it.closeEntry()
            it.putNextEntry(ZipEntry("assets/text.txt"))
            it.write("java.lang.Runtime".toByteArray())
            it.closeEntry()
        }
        return ExtensionScan.scan(jar)
    }

    private fun calls(
        owner: String,
        name: String,
        opcode: Int = Opcodes.INVOKEVIRTUAL,
    ) = scan { visitMethodInsn(opcode, owner, name, "()V", false) }

    @Test
    fun `each finding is seen in a call`() {
        assertEquals(setOf(Finding.STARTS_PROGRAMS), calls("java/lang/Runtime", "exec"))
        assertEquals(setOf(Finding.STARTS_PROGRAMS), calls("java/lang/ProcessBuilder", "start"))
        assertEquals(setOf(Finding.NATIVE_CODE), calls("java/lang/System", "loadLibrary", Opcodes.INVOKESTATIC))
        assertEquals(setOf(Finding.NATIVE_CODE), calls("java/lang/Runtime", "load"))
        assertEquals(setOf(Finding.OWN_CONNECTIONS), calls("java/net/Socket", "<init>", Opcodes.INVOKESPECIAL))
        assertEquals(setOf(Finding.OWN_CONNECTIONS), calls("java/nio/channels/SocketChannel", "open", Opcodes.INVOKESTATIC))
        assertEquals(setOf(Finding.OWN_CONNECTIONS), calls("javax/net/SocketFactory", "createSocket"))
        assertEquals(setOf(Finding.APP_INTERNALS), calls("madoyomi/core/extension/SignatureTrust", "trust"))
        assertEquals(setOf(Finding.APP_INTERNALS), calls("suwayomi/tachidesk/server/ServerConfig", "x"))
    }

    @Test
    fun `also in a method reference, a class constant, a supertype and a name for reflection`() {
        val exec = Handle(Opcodes.H_INVOKEVIRTUAL, "java/lang/Runtime", "exec", "()V", false)
        val bootstrap = Handle(Opcodes.H_INVOKESTATIC, "java/lang/invoke/LambdaMetafactory", "metafactory", "()V", false)
        assertEquals(setOf(Finding.STARTS_PROGRAMS), scan { visitInvokeDynamicInsn("x", "()V", bootstrap, exec) })
        assertEquals(setOf(Finding.NATIVE_CODE), scan { visitTypeInsn(Opcodes.CHECKCAST, "com/sun/jna/Library") })
        assertEquals(setOf(Finding.APP_INTERNALS), scan(superName = "madoyomi/core/Any"))
        assertEquals(setOf(Finding.STARTS_PROGRAMS), scan { visitLdcInsn("java.lang.ProcessBuilder") })
        assertEquals(setOf(Finding.APP_INTERNALS), scan { visitLdcInsn("suwayomi.tachidesk.server.ServerConfig") })
        assertEquals(
            setOf(Finding.STARTS_PROGRAMS, Finding.OWN_CONNECTIONS),
            scan {
                visitTypeInsn(Opcodes.NEW, "java/net/DatagramSocket")
                visitTypeInsn(Opcodes.NEW, "java/lang/ProcessBuilder")
            },
        )
    }

    @Test
    fun `what normal extensions do isn't a finding`() {
        assertEquals(emptySet(), scan())
        assertEquals(emptySet(), calls("java/lang/Runtime", "availableProcessors"))
        assertEquals(emptySet(), calls("java/lang/System", "currentTimeMillis", Opcodes.INVOKESTATIC))
        // the local server that some anime extensions play from
        assertEquals(emptySet(), calls("java/net/ServerSocket", "accept"))
        assertEquals(emptySet(), calls("java/net/Socket", "getInputStream"))
        assertEquals(emptySet(), calls("okhttp3/OkHttpClient", "newCall"))
        assertEquals(emptySet(), scan { visitLdcInsn("Made with madoyomi.") })
        assertEquals(emptySet(), scan { visitLdcInsn("https://suwayomi.org/x") })
    }
}
