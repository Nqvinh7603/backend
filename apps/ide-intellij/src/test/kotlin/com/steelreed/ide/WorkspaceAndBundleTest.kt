package com.steelreed.ide

import com.steelreed.ide.api.ExerciseDetail
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import org.junit.jupiter.api.io.TempDir
import java.nio.file.Files
import java.nio.file.Path

class WorkspaceAndBundleTest {
    @TempDir
    lateinit var dir: Path

    @Test
    fun `the starter is written once and a member's work is never overwritten`() {
        val file = Workspace.ensureFile(dir, "two-sum", "starter")
        Files.writeString(file, "my solution")

        Workspace.ensureFile(dir, "two-sum", "starter v2")

        assertEquals("my solution", Files.readString(file))
        assertEquals(dir.resolve("two-sum/Main.java"), file)
    }

    @Test
    fun `a blank file left by a locked exercise gets the starter later`() {
        val file = Workspace.ensureFile(dir, "two-sum", "")
        assertEquals(false, Workspace.hasCode(dir, "two-sum"))

        Workspace.ensureFile(dir, "two-sum", "starter")

        assertEquals("starter", Files.readString(file))
        assertEquals(true, Workspace.hasCode(dir, "two-sum"))
    }

    @Test
    fun `only a pro_only exercise sent without its text is locked`() {
        assertEquals(true, ExerciseDetail(access = "pro_only").isLocked)
        assertEquals(false, ExerciseDetail(access = "pro_only", canRun = true, starter = "x").isLocked)
        assertEquals(false, ExerciseDetail(access = "pro", starter = "x").isLocked)
        assertEquals(false, ExerciseDetail(access = "free", canRun = true).isLocked)
    }

    @Test
    fun `only workspace slug Main java counts as an exercise file`() {
        assertEquals("two-sum", Workspace.slugOf(dir, dir.resolve("two-sum/Main.java")))
        assertNull(Workspace.slugOf(dir, dir.resolve("two-sum/Other.java")))
        assertNull(Workspace.slugOf(dir, dir.resolve("a/b/Main.java")))
        assertNull(Workspace.slugOf(dir, dir.resolveSibling("elsewhere").resolve("two-sum/Main.java")))
        assertNull(Workspace.slugOf(dir, dir.resolve("Bad Slug/Main.java")))
    }

    @Test
    fun `a slug cannot escape the workspace`() {
        assertThrows<IllegalArgumentException> { Workspace.fileFor(dir, "../etc") }
    }

    @Test
    fun `home shortcut expands`() {
        assertEquals(Path.of(System.getProperty("user.home"), "Code").toAbsolutePath(), Workspace.resolveDir("~/Code"))
    }

    @Test
    fun `every english key has a vietnamese translation`() {
        fun keys(name: String) = java.util.Properties().apply {
            WorkspaceAndBundleTest::class.java.getResourceAsStream("/messages/$name")!!.reader(Charsets.UTF_8).use { load(it) }
        }.stringPropertyNames()

        assertEquals(keys("SteelReedBundle.properties"), keys("SteelReedBundle_vi.properties"))
    }

    @Test
    fun `messages format with arguments in both languages`() {
        assertEquals("Ví dụ 2", SteelReedBundle.format("vi", "statement.example", 2))
        assertEquals("Example 2", SteelReedBundle.format("en", "statement.example", 2))
        assertEquals("missing.key", SteelReedBundle.format("en", "missing.key"))
    }
}
