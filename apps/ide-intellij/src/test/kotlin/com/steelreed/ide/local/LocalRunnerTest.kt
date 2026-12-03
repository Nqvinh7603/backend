package com.steelreed.ide.local

import com.steelreed.ide.api.Example
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNotNull
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import java.nio.file.Files
import java.nio.file.Path

/** Given a JDK on the member's machine, When "Run examples" runs locally, Then verdicts match the server sandbox's. */
class LocalRunnerTest {

    // ---- parity with the server Grader (apps/api GraderTest) --------------------------------------------------------

    @Test
    fun `normalize ignores line endings, trailing spaces and trailing blank lines but not content`() {
        assertEquals(LocalRunner.normalize("1\n2\n"), LocalRunner.normalize("1  \r\n2\r\n\r\n"))
        assertTrue(LocalRunner.normalize("1\n2\n") != LocalRunner.normalize("1\n 2\n"))
        assertTrue(LocalRunner.normalize("1\n2\n") != LocalRunner.normalize("12\n"))
        assertEquals("a\nb", LocalRunner.normalize("a\rb\r"))
        assertEquals("", LocalRunner.normalize(null))
        assertEquals("", LocalRunner.normalize("\n\n  \n"))
        assertEquals("  x", LocalRunner.normalize("  x  \n"))
    }

    @Test
    fun `diagnostics parse javac lines with any path prefix, at most 30`() {
        val output = """
            /tmp/steelreed-run-1/Main.java:3: error: ';' expected
            Main.java:7: warning: [removal] Integer(int) in Integer has been deprecated
            C:\Users\me\AppData\Local\Temp\x\Main.java:12: error: cannot find symbol
            Note: some other line
        """.trimIndent()
        val list = LocalRunner.diagnostics(output)
        assertEquals(listOf(3, 7, 12), list.map { it.line })
        assertEquals(listOf("error", "warning", "error"), list.map { it.severity })
        assertEquals("';' expected", list[0].message)
        assertEquals(30, LocalRunner.diagnostics((1..40).joinToString("\n") { "Main.java:$it: error: x" }).size)
    }

    @Test
    fun `local time budget is three times the server limit, at least two seconds`() {
        assertEquals(2_000, LocalRunner.timeLimitMs(500))
        assertEquals(6_000, LocalRunner.timeLimitMs(2_000))
    }

    // ---- real runs on a local JDK 25 --------------------------------------------------------------------------------

    private val jdk: Jdk? by lazy {
        val home = Path.of(System.getenv("STEELREED_TEST_JDK") ?: "/Users/nguyenquangvinh/Library/Java/JavaVirtualMachines/jdk-25.0.4.1+1/Contents/Home")
        Jdk.fromHome(home, "test") ?: Jdk.fromHome(Path.of(System.getProperty("java.home")), "test")
    }

    private fun jdk(): Jdk {
        val found = jdk
        assumeTrue(found != null && found.major >= Jdk.MIN_MAJOR, "needs a JDK 21+")
        return found!!
    }

    private val echoSum = """
        import java.util.*;
        public class Main {
            public static void main(String[] args) {
                Scanner in = new Scanner(System.in);
                long sum = 0;
                while (in.hasNextLong()) sum += in.nextLong();
                System.out.println(sum);
            }
        }
    """.trimIndent()

    @Test
    fun `correct program passes, a wrong expectation is WRONG_ANSWER`() {
        val run = LocalRunner.run(jdk(), echoSum, listOf(Example("1 2 3", "6"), Example("10 20", "31\n")), 1000, 256)
        assertTrue(run.compiled)
        assertEquals(listOf("PASSED", "WRONG_ANSWER"), run.tests!!.map { it.verdict })
        assertEquals(1, run.passed)
        assertEquals(2, run.total)
        assertFalse(run.accepted, "a local run never marks an exercise solved")
        assertEquals("30\n", run.tests!![1].stdout)
    }

    @Test
    fun `compile error returns diagnostics on the right line and no tests`() {
        val source = "public class Main {\n  public static void main(String[] a) {\n    int x = \n  }\n}\n"
        val run = LocalRunner.run(jdk(), source, listOf(Example("", "")), 1000, 256)
        assertFalse(run.compiled)
        assertTrue(run.diagnostics!!.isNotEmpty())
        assertTrue(run.diagnostics!!.all { it.line in 3..4 }, run.diagnostics.toString())
        assertTrue(run.compileOutput!!.contains("Main.java"))
        assertFalse(run.compileOutput!!.contains("steelreed-run-"), "temp path must not leak into the output")
        assertTrue(run.tests!!.isEmpty())
    }

    @Test
    fun `infinite loop is TIME_LIMIT and the process is killed`() {
        val source = "public class Main { public static void main(String[] a) { while (true) {} } }"
        val started = System.nanoTime()
        val run = LocalRunner.run(jdk(), source, listOf(Example("", "x")), 100, 64)
        val elapsedMs = (System.nanoTime() - started) / 1_000_000
        assertEquals("TIME_LIMIT", run.tests!!.single().verdict)
        assertTrue(elapsedMs < 15_000, "took $elapsedMs ms")
    }

    @Test
    fun `non-zero exit is RUNTIME_ERROR with stderr kept`() {
        val source = "public class Main { public static void main(String[] a) { throw new IllegalStateException(\"boom\"); } }"
        val test = LocalRunner.run(jdk(), source, listOf(Example("", "")), 1000, 64).tests!!.single()
        assertEquals("RUNTIME_ERROR", test.verdict)
        assertTrue(test.stderr!!.contains("boom"))
        val exit = LocalRunner.run(jdk(), "public class Main { public static void main(String[] a) { System.exit(1); } }", listOf(Example("", "")), 1000, 64)
        assertEquals("RUNTIME_ERROR", exit.tests!!.single().verdict)
    }

    @Test
    fun `huge output is OUTPUT_LIMIT`() {
        val source = "public class Main { public static void main(String[] a) { String s = \"x\".repeat(1000); for (int i = 0; i < 1000; i++) System.out.println(s); } }"
        assertEquals("OUTPUT_LIMIT", LocalRunner.run(jdk(), source, listOf(Example("", "x")), 2000, 64).tests!!.single().verdict)
    }

    @Test
    fun `cancelling skips the remaining examples`() {
        var calls = 0
        val run = LocalRunner.run(jdk(), echoSum, listOf(Example("1", "1"), Example("2", "2")), 1000, 64) { calls++ > 0 }
        assertEquals("NOT_RUN", run.tests!!.last().verdict)
    }

    // ---- JDK discovery ------------------------------------------------------------------------------------------------

    private fun fakeJdk(root: Path, name: String): Path {
        val home = Files.createDirectories(root.resolve(name))
        val bin = Files.createDirectories(home.resolve("bin"))
        Files.createFile(bin.resolve(Jdk.exe("javac")))
        Files.createFile(bin.resolve(Jdk.exe("java")))
        return home
    }

    @Test
    fun `discovery order is setting, project SDK, JAVA_HOME, then PATH, and a JRE is skipped`(@TempDir root: Path) {
        val setting = fakeJdk(root, "setting")
        val project = fakeJdk(root, "project")
        val javaHome = fakeJdk(root, "javahome")
        val onPath = fakeJdk(root, "onpath")
        val jre = Files.createDirectories(root.resolve("jre/bin")).also { Files.createFile(it.resolve(Jdk.exe("java"))) }.parent
        val version: (Path) -> Int? = { 25 }

        assertEquals("settings", Jdk.locate(setting.toString(), project.toString() to "25", javaHome.toString(), onPath.resolve("bin").toString(), version)!!.source)
        assertEquals("project", Jdk.locate("", project.toString() to "Java 21.0.5", javaHome.toString(), null, version)!!.let { assertEquals(21, it.major); it.source })
        assertEquals("JAVA_HOME", Jdk.locate(null, null, javaHome.toString(), onPath.resolve("bin").toString(), version)!!.source)
        assertEquals("PATH", Jdk.locate(null, null, jre.toString(), onPath.resolve("bin").toString(), version)!!.source)
        assertNull(Jdk.locate(root.resolve("missing").toString(), null, jre.toString(), "", version))
    }

    @Test
    fun `version strings parse to a major`() {
        assertEquals(25, Jdk.parseMajor("25.0.4"))
        assertEquals(21, Jdk.parseMajor("21"))
        assertEquals(8, Jdk.parseMajor("1.8.0_392"))
        assertEquals(17, Jdk.parseMajor("java version \"17.0.2\""))
        assertEquals(21, Jdk.parseMajor("corretto-21.0.5"))
        assertNull(Jdk.parseMajor("unknown"))
        assertNotNull(jdk?.major)
    }
}
