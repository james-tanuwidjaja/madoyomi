package madoyomi.exthost

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import io.github.oshai.kotlinlogging.KotlinLogging
import org.objectweb.asm.ClassReader
import org.objectweb.asm.ClassVisitor
import org.objectweb.asm.ClassWriter
import org.objectweb.asm.MethodVisitor
import org.objectweb.asm.Opcodes
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardCopyOption
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream
import kotlin.io.path.deleteIfExists
import kotlin.io.path.inputStream
import kotlin.io.path.name
import kotlin.io.path.outputStream

/**
 * Repairs calls to an interface's static methods (and `super` calls to its default methods) in jars dex2jar made.
 *
 * A dex file doesn't say whether the class such a call names is an interface; a class file must (`InterfaceMethodref`
 * instead of `Methodref`). dex2jar always writes `Methodref`, so the JVM throws `IncompatibleClassChangeError` when the
 * call first runs. `Job.cancel$default` of kotlinx-coroutines is one: since its interfaces compile to JVM default
 * methods, their `$default` helpers are static methods of the interface itself.
 *
 * It needs only the jar, not the APK, so jars converted by an older Madoyomi are repaired too, when they are loaded.
 */
object InterfaceCallRepair {
    private val logger = KotlinLogging.logger {}

    // the constant pool tag of a Methodref
    private const val METHODREF = 10

    /**
     * Repairs [jar] in place and returns how many calls were rewritten; a jar with none is left untouched. Nothing may
     * have the jar open. The new jar is complete before it replaces the old one.
     */
    fun repair(jar: Path): Int {
        val entries = linkedMapOf<String, ByteArray>()
        ZipInputStream(jar.inputStream()).use { zip ->
            generateSequence { zip.nextEntry }.filterNot { it.isDirectory }.forEach { entries[it.name] = zip.readBytes() }
        }
        val repaired = repair(entries)
        if (repaired == 0) return 0
        val temp = jar.resolveSibling("${jar.name}.tmp")
        try {
            ZipOutputStream(temp.outputStream()).use { zip ->
                entries.forEach { (name, bytes) ->
                    zip.putNextEntry(ZipEntry(name))
                    zip.write(bytes)
                    zip.closeEntry()
                }
            }
            JarFileCache.evict(jar)
            Files.move(temp, jar, StandardCopyOption.REPLACE_EXISTING)
        } finally {
            temp.deleteIfExists()
        }
        logger.info { "Repaired $repaired interface method call(s) in $jar" }
        return repaired
    }

    /** Repairs the classes among a jar's [entries] (entry name to content) and returns how many calls were rewritten. */
    fun repair(entries: MutableMap<String, ByteArray>): Int {
        val interfaces = Interfaces(entries)
        var repaired = 0
        entries.keys.filter { it.endsWith(".class") }.forEach { entryName ->
            try {
                val reader = ClassReader(entries.getValue(entryName))
                if (!mayNeedRepair(reader, interfaces)) return@forEach
                // not ClassWriter(reader, 0): that keeps the old constant pool, wrong references included
                val writer = ClassWriter(0)
                val rewriter = Rewriter(writer, interfaces)
                reader.accept(rewriter, 0)
                if (rewriter.count > 0) {
                    entries[entryName] = writer.toByteArray()
                    repaired += rewriter.count
                }
            } catch (e: RuntimeException) {
                // the class stays as it was
                logger.warn(e) { "Could not check the interface calls of $entryName" }
            }
        }
        return repaired
    }

    /** Whether the class's constant pool has a `Methodref` to an interface. Much faster than reading its code. */
    private fun mayNeedRepair(
        reader: ClassReader,
        interfaces: Interfaces,
    ): Boolean {
        val buffer = CharArray(reader.maxStringLength)
        return (1 until reader.itemCount).any { index ->
            val offset = reader.getItem(index)
            // 0: the unused second slot of a long or double
            offset > 0 && reader.readByte(offset - 1) == METHODREF && reader.readClass(offset, buffer) in interfaces
        }
    }

    private class Rewriter(
        writer: ClassWriter,
        private val interfaces: Interfaces,
    ) : ClassVisitor(Opcodes.ASM9, writer) {
        var count = 0
            private set

        override fun visitMethod(
            access: Int,
            name: String,
            descriptor: String,
            signature: String?,
            exceptions: Array<out String>?,
        ): MethodVisitor =
            object : MethodVisitor(Opcodes.ASM9, super.visitMethod(access, name, descriptor, signature, exceptions)) {
                override fun visitMethodInsn(
                    opcode: Int,
                    owner: String,
                    name: String,
                    descriptor: String,
                    isInterface: Boolean,
                ) {
                    val wrong =
                        !isInterface &&
                            (opcode == Opcodes.INVOKESTATIC || (opcode == Opcodes.INVOKESPECIAL && name != "<init>")) &&
                            owner in interfaces
                    if (wrong) count++
                    super.visitMethodInsn(opcode, owner, name, descriptor, isInterface || wrong)
                }
            }
    }

    /** Which classes are interfaces, read from their class files (nothing is loaded): the host's first, as extensions see them. */
    private class Interfaces(
        private val entries: Map<String, ByteArray>,
    ) {
        private val known = mutableMapOf<String, Boolean>()
        private val hostLoader = InterfaceCallRepair::class.java.classLoader

        operator fun contains(name: String): Boolean =
            known.getOrPut(name) {
                if (name.startsWith("[")) return@getOrPut false
                val file = "$name.class"
                val bytes =
                    ClassLoader.getSystemResourceAsStream(file)?.use { it.readBytes() }
                        ?: entries[file]
                        ?: hostLoader.getResourceAsStream(file)?.use { it.readBytes() }
                bytes != null && ClassReader(bytes).access and Opcodes.ACC_INTERFACE != 0
            }
    }
}
