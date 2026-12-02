package com.steelreed.ide.local

import java.io.File
import java.nio.file.Files
import java.nio.file.Path
import java.util.concurrent.TimeUnit

/** A JDK found on the member's machine: `javac` and `java` of the same home, and its major version. */
data class Jdk(val home: Path, val major: Int, val source: String) {
    val javac: Path get() = home.resolve("bin").resolve(exe("javac"))
    val java: Path get() = home.resolve("bin").resolve(exe("java"))

    companion object {
        /** Local runs need at least Java 21 (records, switch patterns, text blocks in the starters). */
        const val MIN_MAJOR = 21

        /** The server grades with Java 25: older JDKs run locally but may reject newer syntax. */
        const val SERVER_MAJOR = 25

        private val WINDOWS = System.getProperty("os.name").lowercase().contains("win")

        fun exe(name: String) = if (WINDOWS) "$name.exe" else name

        /**
         * First usable JDK in order: plugin setting → project SDK → JAVA_HOME → PATH. A candidate must have both
         * `bin/javac` and `bin/java` (a JRE is not enough). `versionOf` is injectable for tests.
         */
        fun locate(
            settingHome: String?,
            projectSdk: Pair<String, String?>?,
            javaHome: String?,
            path: String?,
            versionOf: (Path) -> Int? = ::detectMajor,
        ): Jdk? {
            settingHome?.trim()?.takeIf { it.isNotEmpty() }?.let { home -> fromHome(Path.of(home), "settings", versionOf)?.let { return it } }
            projectSdk?.let { (home, versionString) ->
                val dir = Path.of(home)
                if (hasTools(dir)) {
                    val major = versionString?.let(::parseMajor) ?: versionOf(dir)
                    if (major != null) return Jdk(dir, major, "project")
                }
            }
            javaHome?.trim()?.takeIf { it.isNotEmpty() }?.let { home -> fromHome(Path.of(home), "JAVA_HOME", versionOf)?.let { return it } }
            path?.split(File.pathSeparator)?.forEach { entry ->
                if (entry.isBlank()) return@forEach
                val javac = Path.of(entry).resolve(exe("javac"))
                if (Files.isRegularFile(javac)) {
                    // Follow symlinks (/usr/bin/javac → …/jdk/bin/javac) to find the real home.
                    val home = runCatching { javac.toRealPath().parent?.parent }.getOrNull() ?: return@forEach
                    fromHome(home, "PATH", versionOf)?.let { return it }
                }
            }
            return null
        }

        fun fromHome(home: Path, source: String, versionOf: (Path) -> Int? = ::detectMajor): Jdk? {
            if (!hasTools(home)) return null
            val major = versionOf(home) ?: return null
            return Jdk(home, major, source)
        }

        private fun hasTools(home: Path) =
            Files.isRegularFile(home.resolve("bin").resolve(exe("javac"))) && Files.isRegularFile(home.resolve("bin").resolve(exe("java")))

        /** Major version from the JDK's `release` file, else from `java -version`. */
        fun detectMajor(home: Path): Int? {
            val release = home.resolve("release")
            if (Files.isRegularFile(release)) {
                Files.readAllLines(release).firstOrNull { it.startsWith("JAVA_VERSION=") }?.let { line ->
                    parseMajor(line.substringAfter('=').trim('"'))?.let { return it }
                }
            }
            return runCatching {
                val process = ProcessBuilder(home.resolve("bin").resolve(exe("java")).toString(), "-version").redirectErrorStream(true).start()
                val text = process.inputStream.bufferedReader().readText()
                if (!process.waitFor(10, TimeUnit.SECONDS)) process.destroyForcibly()
                Regex("""version "([^"]+)"""").find(text)?.groupValues?.get(1)?.let(::parseMajor)
            }.getOrNull()
        }

        /** "25.0.4", "21", "1.8.0_392", "java version \"17.0.2\"", "corretto-21.0.5" → major. */
        fun parseMajor(version: String): Int? {
            val digits = Regex("""(\d+)(?:\.(\d+))?""").find(version) ?: return null
            val first = digits.groupValues[1].toIntOrNull() ?: return null
            return if (first == 1) digits.groupValues[2].toIntOrNull() else first
        }
    }
}
