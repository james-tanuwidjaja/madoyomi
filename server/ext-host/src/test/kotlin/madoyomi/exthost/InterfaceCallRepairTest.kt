package madoyomi.exthost

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import kotlinx.coroutines.Job
import org.junit.jupiter.api.io.TempDir
import org.objectweb.asm.ClassWriter
import org.objectweb.asm.MethodVisitor
import org.objectweb.asm.Opcodes
import suwayomi.tachidesk.manga.impl.util.ChildFirstURLClassLoader
import java.lang.reflect.InvocationTargetException
import java.nio.file.Path
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import kotlin.io.path.outputStream
import kotlin.io.path.readBytes
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertIs
import kotlin.test.assertTrue

/** [InterfaceCallRepair] on jars with the calls dex2jar writes for a dex's `invoke-static` and `invoke-super`. */
class InterfaceCallRepairTest {
    @TempDir
    lateinit var tmp: Path

    private fun jar(vararg classes: Pair<String, ByteArray>): Path =
        tmp.resolve("extension.jar").also { jar ->
            val files = classes.map { (name, bytes) -> "$name.class" to bytes } + ("assets/a.txt" to "text".toByteArray())
            ZipOutputStream(jar.outputStream()).use { zip ->
                files.forEach { (name, bytes) ->
                    zip.putNextEntry(ZipEntry(name))
                    zip.write(bytes)
                    zip.closeEntry()
                }
            }
        }

    /** `t.Probe`, with [interfaces] and a constructor, whose `static run(desc)` is [code]. */
    private fun probe(
        desc: String,
        interfaces: Array<String> = emptyArray(),
        more: (ClassWriter) -> Unit = {},
        code: MethodVisitor.() -> Unit,
    ): ByteArray {
        val cw = ClassWriter(ClassWriter.COMPUTE_MAXS)
        cw.visit(Opcodes.V1_8, Opcodes.ACC_PUBLIC, "t/Probe", null, "java/lang/Object", interfaces)
        cw.method(Opcodes.ACC_PUBLIC, "<init>", "()V") {
            visitVarInsn(Opcodes.ALOAD, 0)
            visitMethodInsn(Opcodes.INVOKESPECIAL, "java/lang/Object", "<init>", "()V", false)
            visitInsn(Opcodes.RETURN)
        }
        cw.method(Opcodes.ACC_PUBLIC or Opcodes.ACC_STATIC, "run", desc, code)
        more(cw)
        cw.visitEnd()
        return cw.toByteArray()
    }

    private fun ClassWriter.method(
        access: Int,
        name: String,
        desc: String,
        code: MethodVisitor.() -> Unit,
    ) = visitMethod(access, name, desc, null, null).run {
        visitCode()
        code()
        visitMaxs(0, 0)
        visitEnd()
    }

    /** The interface `t.Api` with a static and a default method, both returning "ok". */
    private fun api(): ByteArray {
        val cw = ClassWriter(ClassWriter.COMPUTE_MAXS)
        cw.visit(Opcodes.V1_8, API_ACCESS, "t/Api", null, "java/lang/Object", null)
        listOf("make" to Opcodes.ACC_STATIC, "text" to 0).forEach { (name, flag) ->
            cw.method(Opcodes.ACC_PUBLIC or flag, name, STRING) {
                visitLdcInsn("ok")
                visitInsn(Opcodes.ARETURN)
            }
        }
        cw.visitEnd()
        return cw.toByteArray()
    }

    private fun run(
        jar: Path,
        vararg args: Any?,
    ): Any? =
        ChildFirstURLClassLoader(arrayOf(jar.toUri().toURL())).use { loader ->
            val run = loader.loadClass("t.Probe").declaredMethods.single { it.name == "run" }
            try {
                run.invoke(null, *args)
            } catch (e: InvocationTargetException) {
                throw e.targetException
            }
        }

    @Test
    fun `a call to a host interface's static method runs after the repair`() {
        val jar =
            jar(
                "t/Probe" to
                    probe("(Lkotlinx/coroutines/Job;)V") {
                        visitVarInsn(Opcodes.ALOAD, 0)
                        visitInsn(Opcodes.ACONST_NULL)
                        visitInsn(Opcodes.ICONST_1)
                        visitInsn(Opcodes.ACONST_NULL)
                        visitMethodInsn(
                            Opcodes.INVOKESTATIC,
                            "kotlinx/coroutines/Job",
                            "cancel\$default",
                            "(Lkotlinx/coroutines/Job;Ljava/util/concurrent/CancellationException;ILjava/lang/Object;)V",
                            false,
                        )
                        visitInsn(Opcodes.RETURN)
                    },
            )
        val job = Job()
        assertFailsWith<IncompatibleClassChangeError> { run(jar, job) }

        assertEquals(1, InterfaceCallRepair.repair(jar))

        run(jar, job)
        assertTrue(job.isCancelled)
    }

    @Test
    fun `a call to a JDK interface's static method runs after the repair`() {
        val jar =
            jar(
                "t/Probe" to
                    probe("()Ljava/util/Comparator;") {
                        visitMethodInsn(Opcodes.INVOKESTATIC, "java/util/Comparator", "naturalOrder", "()Ljava/util/Comparator;", false)
                        visitInsn(Opcodes.ARETURN)
                    },
            )
        assertFailsWith<IncompatibleClassChangeError> { run(jar) }

        assertEquals(1, InterfaceCallRepair.repair(jar))

        assertIs<Comparator<*>>(run(jar))
    }

    @Test
    fun `static and super calls to the jar's own interface run after the repair`() {
        val probe =
            probe(
                STRING,
                interfaces = arrayOf("t/Api"),
                more = { cw ->
                    cw.method(Opcodes.ACC_PUBLIC, "text", STRING) {
                        visitVarInsn(Opcodes.ALOAD, 0)
                        visitMethodInsn(Opcodes.INVOKESPECIAL, "t/Api", "text", STRING, false)
                        visitInsn(Opcodes.ARETURN)
                    }
                },
            ) {
                visitMethodInsn(Opcodes.INVOKESTATIC, "t/Api", "make", STRING, false)
                visitTypeInsn(Opcodes.NEW, "t/Probe")
                visitInsn(Opcodes.DUP)
                visitMethodInsn(Opcodes.INVOKESPECIAL, "t/Probe", "<init>", "()V", false)
                visitMethodInsn(Opcodes.INVOKEVIRTUAL, "t/Probe", "text", STRING, false)
                visitMethodInsn(Opcodes.INVOKEVIRTUAL, "java/lang/String", "concat", "(Ljava/lang/String;)Ljava/lang/String;", false)
                visitInsn(Opcodes.ARETURN)
            }
        val jar = jar("t/Probe" to probe, "t/Api" to api())
        assertFailsWith<LinkageError> { run(jar) }

        assertEquals(2, InterfaceCallRepair.repair(jar))

        assertEquals("okok", run(jar))
    }

    @Test
    fun `a jar with nothing to repair isn't rewritten`() {
        val jar =
            jar(
                "t/Probe" to
                    probe(STRING) {
                        visitInsn(Opcodes.ICONST_1)
                        visitMethodInsn(Opcodes.INVOKESTATIC, "java/lang/String", "valueOf", "(I)Ljava/lang/String;", false)
                        visitInsn(Opcodes.ARETURN)
                    },
                "t/Api" to api(),
            )
        val before = jar.readBytes()

        assertEquals(0, InterfaceCallRepair.repair(jar))

        assertContentEquals(before, jar.readBytes())
    }

    @Test
    fun `a repaired jar needs no second repair and keeps its other files`() {
        val jar =
            jar(
                "t/Probe" to
                    probe(STRING) {
                        visitMethodInsn(Opcodes.INVOKESTATIC, "t/Api", "make", STRING, false)
                        visitInsn(Opcodes.ARETURN)
                    },
                "t/Api" to api(),
            )
        assertEquals(1, InterfaceCallRepair.repair(jar))
        assertEquals(0, InterfaceCallRepair.repair(jar))
        ChildFirstURLClassLoader(arrayOf(jar.toUri().toURL())).use { loader ->
            assertEquals("text", loader.getResourceAsStream("assets/a.txt")!!.use { it.readBytes().decodeToString() })
        }
    }

    private companion object {
        const val STRING = "()Ljava/lang/String;"
        const val API_ACCESS = Opcodes.ACC_PUBLIC or Opcodes.ACC_INTERFACE or Opcodes.ACC_ABSTRACT
    }
}
