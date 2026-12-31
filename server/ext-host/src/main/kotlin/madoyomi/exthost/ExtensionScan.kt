package madoyomi.exthost

/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import org.objectweb.asm.ClassReader
import org.objectweb.asm.ClassVisitor
import org.objectweb.asm.Handle
import org.objectweb.asm.MethodVisitor
import org.objectweb.asm.Opcodes
import org.objectweb.asm.Type
import java.nio.file.Path
import java.util.zip.ZipFile

/**
 * Reads an extension jar's code, without running it, for things a normal extension has no use for, so the app can ask
 * before it installs one. It is a help for the user, not protection: an extension runs with the user's own rights, and
 * code can be written so that this doesn't see what it does. A jar without findings isn't safe for that reason.
 */
object ExtensionScan {
    enum class Finding {
        /** Starts other programs. */
        STARTS_PROGRAMS,

        /** Loads native code (a DLL). */
        NATIVE_CODE,

        /**
         * Opens network connections of its own, past the app's network code. Listening on this PC isn't one: several
         * normal anime extensions serve their video to the player from a small local server.
         */
        OWN_CONNECTIONS,

        /** Uses the app's own classes, not just the extension API. */
        APP_INTERNALS,
    }

    /** What [jar]'s classes do, in [Finding]'s order. */
    fun scan(jar: Path): Set<Finding> {
        val found = sortedSetOf<Finding>()
        ZipFile(jar.toFile()).use { zip ->
            zip
                .entries()
                .asSequence()
                .filter { it.name.endsWith(".class") }
                .forEach { entry ->
                    val bytes = zip.getInputStream(entry).use { it.readBytes() }
                    ClassReader(bytes).accept(Visitor(found), ClassReader.SKIP_DEBUG or ClassReader.SKIP_FRAMES)
                }
        }
        return found
    }

    private fun ofClass(name: String): Finding? =
        when {
            name == "java/lang/ProcessBuilder" -> Finding.STARTS_PROGRAMS
            name.startsWith("java/lang/foreign/") || name.startsWith("com/sun/jna/") -> Finding.NATIVE_CODE
            name in CONNECTIONS -> Finding.OWN_CONNECTIONS
            APP_PACKAGES.any(name::startsWith) -> Finding.APP_INTERNALS
            else -> null
        }

    private fun ofMember(
        owner: String,
        name: String,
    ): Finding? =
        when {
            owner == "java/lang/Runtime" && name == "exec" -> {
                Finding.STARTS_PROGRAMS
            }

            (owner == "java/lang/Runtime" || owner == "java/lang/System") && (name == "load" || name == "loadLibrary") -> {
                Finding.NATIVE_CODE
            }

            // an accepted connection's streams are read and closed through Socket too
            owner == "java/net/Socket" && (name == "<init>" || name == "connect") -> {
                Finding.OWN_CONNECTIONS
            }

            owner in SOCKET_FACTORIES && name == "createSocket" -> {
                Finding.OWN_CONNECTIONS
            }

            else -> {
                ofClass(owner)
            }
        }

    /** A class named in a string, for reflection. */
    private fun ofText(text: String): Finding? =
        when (text) {
            "java.lang.Runtime", "java.lang.ProcessBuilder" -> Finding.STARTS_PROGRAMS
            else -> Finding.APP_INTERNALS.takeIf { CLASS_NAME.matches(text) && APP_PACKAGES.any(text.replace('.', '/')::startsWith) }
        }

    private val CONNECTIONS =
        setOf(
            "java/net/DatagramSocket",
            "java/net/MulticastSocket",
            "java/nio/channels/AsynchronousSocketChannel",
            "java/nio/channels/DatagramChannel",
            "java/nio/channels/SocketChannel",
        )
    private val SOCKET_FACTORIES = setOf("javax/net/SocketFactory", "javax/net/ssl/SSLSocketFactory")
    private val APP_PACKAGES = listOf("madoyomi/", "suwayomi/")
    private val CLASS_NAME = Regex("^[A-Za-z_][\\w$]*([./][A-Za-z_][\\w$]*)+$")

    private class Visitor(
        private val found: MutableSet<Finding>,
    ) : ClassVisitor(Opcodes.ASM9) {
        private fun add(finding: Finding?) {
            if (finding != null) found += finding
        }

        override fun visit(
            version: Int,
            access: Int,
            name: String,
            signature: String?,
            superName: String?,
            interfaces: Array<out String>?,
        ) {
            superName?.let { add(ofClass(it)) }
            interfaces?.forEach { add(ofClass(it)) }
        }

        override fun visitMethod(
            access: Int,
            name: String,
            descriptor: String,
            signature: String?,
            exceptions: Array<out String>?,
        ): MethodVisitor =
            object : MethodVisitor(Opcodes.ASM9) {
                override fun visitMethodInsn(
                    opcode: Int,
                    owner: String,
                    name: String,
                    descriptor: String,
                    isInterface: Boolean,
                ) = add(ofMember(owner, name))

                override fun visitFieldInsn(
                    opcode: Int,
                    owner: String,
                    name: String,
                    descriptor: String,
                ) = add(ofClass(owner))

                override fun visitTypeInsn(
                    opcode: Int,
                    type: String,
                ) = add(ofClass(type))

                override fun visitLdcInsn(value: Any) = constant(value)

                override fun visitInvokeDynamicInsn(
                    name: String,
                    descriptor: String,
                    bootstrap: Handle,
                    vararg arguments: Any,
                ) = arguments.forEach(::constant)

                private fun constant(value: Any) {
                    when (value) {
                        is String -> add(ofText(value))
                        is Handle -> add(ofMember(value.owner, value.name))
                        is Type -> if (value.sort == Type.OBJECT) add(ofClass(value.internalName))
                    }
                }
            }
    }
}
