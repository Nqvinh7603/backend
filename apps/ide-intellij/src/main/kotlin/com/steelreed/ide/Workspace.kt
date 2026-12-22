package com.steelreed.ide

import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.Paths

/**
 * Exercise files live in `<workspace>/<slug>/Main.java` (workspace default `~/SteelReed`). A file is a SteelReed
 * exercise exactly when it sits there, so actions and the editor banner recognise it from its path alone.
 */
object Workspace {
    const val FILE_NAME = "Main.java"
    private val SLUG = Regex("^[a-z0-9-]{1,120}$")

    fun defaultDir(): String = Paths.get(System.getProperty("user.home"), "SteelReed").toString()

    fun resolveDir(configured: String?): Path {
        val raw = configured?.trim().orEmpty().ifEmpty { defaultDir() }
        val expanded = if (raw == "~" || raw.startsWith("~/")) System.getProperty("user.home") + raw.substring(1) else raw
        return Paths.get(expanded).toAbsolutePath().normalize()
    }

    fun fileFor(dir: Path, slug: String): Path {
        require(SLUG.matches(slug)) { "Invalid exercise id: $slug" }
        return dir.resolve(slug).resolve(FILE_NAME)
    }

    /** The exercise slug of [file], or null when it is not `<workspace>/<slug>/Main.java`. */
    fun slugOf(dir: Path, file: Path): String? {
        val normalized = file.toAbsolutePath().normalize()
        if (normalized.fileName?.toString() != FILE_NAME) return null
        val parent = normalized.parent ?: return null
        if (parent.parent != dir) return null
        return parent.fileName?.toString()?.takeIf { SLUG.matches(it) }
    }

    /** The member already wrote something for this exercise (for example while Pro was active). */
    fun hasCode(dir: Path, slug: String): Boolean {
        val file = fileFor(dir, slug)
        return Files.exists(file) && Files.readString(file).isNotBlank()
    }

    /**
     * Writes the starter only when the file does not exist yet, or is still blank (a Pro exercise opened before Pro has
     * no starter): a member's work is never overwritten.
     */
    fun ensureFile(dir: Path, slug: String, starter: String): Path {
        val file = fileFor(dir, slug)
        if (!Files.exists(file) || (starter.isNotEmpty() && Files.readString(file).isBlank())) {
            Files.createDirectories(file.parent)
            Files.writeString(file, starter)
        }
        return file
    }
}
