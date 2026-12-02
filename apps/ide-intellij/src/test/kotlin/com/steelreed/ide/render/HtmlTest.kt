package com.steelreed.ide.render

import com.steelreed.ide.SteelReedBundle
import com.steelreed.ide.api.Diagnostic
import com.steelreed.ide.api.Example
import com.steelreed.ide.api.ExerciseDetail
import com.steelreed.ide.api.GradedRun
import com.steelreed.ide.api.GradedTest
import com.steelreed.ide.api.RunMode
import com.steelreed.ide.api.RunResponse
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class HtmlTest {
    private val en: Messages = { key, args -> SteelReedBundle.format("en", key, *args) }
    private val vi: Messages = { key, args -> SteelReedBundle.format("vi", key, *args) }
    private val palette = Palette()

    private fun run(mode: RunMode, result: GradedRun?, status: String = "DONE") = RunResponse(id = "r", mode = mode, status = status, result = result)

    @Test
    fun `given passing examples when running then it says so and invites a submission`() {
        val html = Html.result(palette, run(RunMode.RUN, GradedRun(compiled = true, tests = listOf(GradedTest(0, false, "PASSED", 12, 20480)), passed = 1, total = 1)), en)

        assertTrue(html.contains("All examples passed (1/1)"))
        assertTrue(html.contains("Passed"))
        assertTrue(html.contains("12 ms"))
        assertTrue(html.contains("20 MB"))
    }

    @Test
    fun `given a local run then the badge says so, memory is not shown and an older JDK gets the hint`() {
        val ok = Html.result(palette, run(RunMode.RUN, GradedRun(compiled = true, tests = listOf(GradedTest(0, false, "PASSED", 30, 0)), passed = 1, total = 1)), vi,
            badge = SteelReedBundle.format("vi", "local.badge", 25))
        assertTrue(ok.contains("Chạy trên máy bạn · JDK 25 · không tính lượt nộp"))
        assertTrue(ok.contains("—"))
        assertFalse(ok.contains("0 MB"))

        val failed = Html.result(palette, run(RunMode.RUN, GradedRun(compiled = false, diagnostics = listOf(Diagnostic(3, "error", "x")))), en,
            badge = "local", hint = SteelReedBundle.format("en", "local.olderJdkHint", 21, 25))
        assertTrue(failed.contains("the server grades with Java 25"))
    }

    @Test
    fun `given an accepted submission then the headline is Accepted`() {
        val html = Html.result(palette, run(RunMode.SUBMIT, GradedRun(compiled = true, tests = listOf(GradedTest(0, true, "PASSED")), passed = 1, total = 1, accepted = true)), vi)

        assertTrue(html.contains("Đạt: qua 1/1 test"))
        assertTrue(html.contains("Test ẩn 1"))
    }

    @Test
    fun `given a wrong visible test then input expected and output are shown, escaped`() {
        val test = GradedTest(1, false, "WRONG_ANSWER", 5, 1024, input = "a<b", expected = "3", stdout = "4 & more")
        val html = Html.result(palette, run(RunMode.RUN, GradedRun(compiled = true, tests = listOf(test), passed = 0, total = 1)), en)

        assertTrue(html.contains("0/1 tests passed"))
        assertTrue(html.contains("Wrong answer"))
        assertTrue(html.contains("a&lt;b"))
        assertTrue(html.contains("4 &amp; more"))
        assertFalse(html.contains("a<b"))
    }

    @Test
    fun `given a hidden failed test then its input is never rendered`() {
        val test = GradedTest(3, true, "WRONG_ANSWER", input = "SECRET")
        val html = Html.result(palette, run(RunMode.SUBMIT, GradedRun(compiled = true, tests = listOf(test), passed = 0, total = 1)), en)

        assertFalse(html.contains("SECRET"))
        assertTrue(html.contains("Hidden test 4"))
    }

    @Test
    fun `given a compile error then diagnostics link to their line`() {
        val result = GradedRun(compiled = false, diagnostics = listOf(Diagnostic(7, "error", "cannot find symbol")), compileOutput = "Main.java:7: error")
        val html = Html.result(palette, run(RunMode.RUN, result), en)

        assertTrue(html.contains("Compilation failed"))
        assertTrue(html.contains("href='line:7'"))
        assertTrue(html.contains("cannot find symbol"))
    }

    @Test
    fun `given a failed sandbox then a retry message is shown`() {
        val html = Html.result(palette, run(RunMode.RUN, null, status = "FAILED"), en)

        assertTrue(html.contains("could not be completed"))
    }

    @Test
    fun `statement renders markdown, examples, limits and hints, and escapes raw html`() {
        val detail = ExerciseDetail(
            slug = "x", title = "Two <sum>", statement = "Read `n` then **print**.\n\n<script>alert(1)</script>",
            examples = listOf(Example("1 2", "3")), hiddenTests = 4, timeLimitMs = 2000, memoryMb = 256,
            difficulty = "easy", minutes = 15, access = "pro", hints = listOf("Use a `HashMap`"), canRun = false,
        )

        val html = Html.statement(palette, detail, en)

        assertTrue(html.contains("Two &lt;sum&gt;"))
        assertTrue(html.contains("<code>n</code>"))
        assertTrue(html.contains("<strong>print</strong>"))
        assertFalse(html.contains("<script>"))
        assertTrue(html.contains("Example 1"))
        assertTrue(html.contains("4 hidden tests"))
        assertTrue(html.contains("Easy · 15 min · Pro"))
        assertTrue(html.contains("<code>HashMap</code>"))
        assertTrue(html.contains("needs SteelReed Pro"))
    }
}
