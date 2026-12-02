package com.steelreed.ide.render

import com.steelreed.ide.api.ExerciseDetail
import com.steelreed.ide.api.GradedTest
import com.steelreed.ide.api.RunMode
import com.steelreed.ide.api.RunResponse
import org.commonmark.ext.gfm.tables.TablesExtension
import org.commonmark.parser.Parser
import org.commonmark.renderer.html.HtmlRenderer

/** Colors of the current IDE theme as CSS hex strings, so the HTML matches light and dark themes. */
data class Palette(
    val foreground: String = "#1f2328",
    val muted: String = "#6b7280",
    val border: String = "#d0d7de",
    val codeBackground: String = "#f3f4f6",
    val success: String = "#1a7f37",
    val error: String = "#cf222e",
    val warning: String = "#9a6700",
    val link: String = "#2563eb",
    val fontFamily: String = "sans-serif",
    val codeFontFamily: String = "monospace",
    val fontSize: Int = 13,
)

/** Text lookup, so rendering stays free of platform classes (tests pass a plain function). */
typealias Messages = (key: String, args: Array<out Any>) -> String

object Html {
    private val extensions = listOf(TablesExtension.create())
    private val parser = Parser.builder().extensions(extensions).build()
    // escapeHtml: statements are plain markdown; any raw HTML in them is shown as text, never interpreted.
    private val renderer = HtmlRenderer.builder().extensions(extensions).escapeHtml(true).sanitizeUrls(true).build()

    fun escape(text: String?): String {
        if (text.isNullOrEmpty()) return ""
        val out = StringBuilder(text.length + 16)
        for (c in text) {
            when (c) {
                '<' -> out.append("&lt;")
                '>' -> out.append("&gt;")
                '&' -> out.append("&amp;")
                '"' -> out.append("&quot;")
                '\'' -> out.append("&#39;")
                else -> out.append(c)
            }
        }
        return out.toString()
    }

    fun markdown(source: String): String = renderer.render(parser.parse(source))

    /** Swing's HTML engine understands CSS 1 plus a little more: keep the styles simple. */
    fun css(p: Palette): String = """
        body { font-family: ${p.fontFamily}; font-size: ${p.fontSize}pt; color: ${p.foreground}; margin: 10px 12px; }
        h1 { font-size: ${p.fontSize + 5}pt; margin: 0 0 4px 0; }
        h2 { font-size: ${p.fontSize + 2}pt; margin: 14px 0 6px 0; }
        h3 { font-size: ${p.fontSize + 1}pt; margin: 10px 0 4px 0; }
        p { margin: 4px 0 8px 0; }
        code { font-family: ${p.codeFontFamily}; background-color: ${p.codeBackground}; }
        pre { font-family: ${p.codeFontFamily}; background-color: ${p.codeBackground}; padding: 6px 8px; margin: 4px 0 8px 0; }
        a { color: ${p.link}; }
        .muted { color: ${p.muted}; }
        .ok { color: ${p.success}; font-weight: bold; }
        .bad { color: ${p.error}; font-weight: bold; }
        .warn { color: ${p.warning}; font-weight: bold; }
        table.tests { border-collapse: collapse; margin: 6px 0; }
        table.tests td, table.tests th { border: 1px solid ${p.border}; padding: 3px 8px; text-align: left; vertical-align: top; }
        .label { color: ${p.muted}; font-size: ${p.fontSize - 1}pt; }
    """.trimIndent()

    fun page(p: Palette, body: String): String = "<html><head><style>${css(p)}</style></head><body>$body</body></html>"

    fun statement(p: Palette, d: ExerciseDetail, m: Messages): String {
        val b = StringBuilder()
        b.append("<h1>").append(escape(d.title)).append("</h1>")
        val meta = listOfNotNull(
            d.difficulty?.let { m("difficulty.$it", emptyArray()) },
            d.minutes.takeIf { it > 0 }?.let { m("statement.minutes", arrayOf(it)) },
            if (d.access == "pro") "Pro" else m("statement.free", emptyArray()),
            if (d.solved) m("statement.solved", emptyArray()) else null,
        )
        b.append("<p class='muted'>").append(escape(meta.joinToString(" · "))).append("</p>")
        b.append(markdown(d.statement))
        d.aiClaim?.takeIf { it.isNotBlank() }?.let { b.append("<p class='muted'>").append(escape(it)).append("</p>") }
        val examples = d.examples.orEmpty()
        examples.forEachIndexed { i, ex ->
            b.append("<h3>").append(escape(m("statement.example", arrayOf(i + 1)))).append("</h3>")
            b.append("<div class='label'>").append(escape(m("statement.input", emptyArray()))).append("</div>")
            b.append("<pre>").append(escape(ex.input)).append("</pre>")
            b.append("<div class='label'>").append(escape(m("statement.output", emptyArray()))).append("</div>")
            b.append("<pre>").append(escape(ex.output)).append("</pre>")
        }
        b.append("<p class='muted'>")
            .append(escape(m("statement.limits", arrayOf(d.hiddenTests, d.timeLimitMs, d.memoryMb))))
            .append("</p>")
        val hints = d.hints.orEmpty()
        if (hints.isNotEmpty()) {
            b.append("<h2>").append(escape(m("statement.hints", emptyArray()))).append("</h2><ol>")
            hints.forEach { b.append("<li>").append(markdownInline(it)).append("</li>") }
            b.append("</ol>")
        }
        if (!d.canRun) b.append("<p class='warn'>").append(escape(m("statement.proOnly", emptyArray()))).append("</p>")
        return page(p, b.toString())
    }

    private fun markdownInline(source: String): String =
        markdown(source).trim().removePrefix("<p>").removeSuffix("</p>")

    /** Results of one run or submission; diagnostic lines link to `line:N` (the panel jumps to the line). */
    fun result(p: Palette, run: RunResponse, m: Messages, badge: String? = null, hint: String? = null): String {
        val b = StringBuilder()
        // Local runs (LocalRunner): "ran on your machine · JDK n · not a submission"; memory is not measured there.
        val isLocal = badge != null
        badge?.let { b.append("<p class='muted'>").append(escape(it)).append("</p>") }
        val isSubmit = run.mode == RunMode.SUBMIT
        val r = run.result
        when {
            run.status == "FAILED" || r == null -> {
                b.append("<p class='bad'>").append(escape(m("result.sandboxFailed", emptyArray()))).append("</p>")
            }
            !r.compiled -> {
                b.append("<p class='bad'>").append(escape(m("result.compileError", emptyArray()))).append("</p>")
                hint?.let { b.append("<p class='muted'>").append(escape(it)).append("</p>") }
                appendDiagnostics(b, r.diagnostics.orEmpty().map { it.line to (it.message ?: "") }, m)
                r.compileOutput?.takeIf { it.isNotBlank() }?.let { b.append("<pre>").append(escape(it)).append("</pre>") }
            }
            else -> {
                val headline = when {
                    isSubmit && r.accepted -> "<p class='ok'>" + escape(m("result.accepted", arrayOf(r.passed, r.total))) + "</p>"
                    r.passed == r.total -> "<p class='ok'>" + escape(m("result.examplesPassed", arrayOf(r.passed, r.total))) + "</p>"
                    else -> "<p class='bad'>" + escape(m("result.failed", arrayOf(r.passed, r.total))) + "</p>"
                }
                b.append(headline)
                appendDiagnostics(b, r.diagnostics.orEmpty().map { it.line to (it.message ?: "") }, m)
                b.append("<table class='tests'><tr>")
                    .append("<th>#</th><th>").append(escape(m("result.verdict", emptyArray())))
                    .append("</th><th>").append(escape(m("result.time", emptyArray())))
                    .append("</th><th>").append(escape(m("result.memory", emptyArray()))).append("</th></tr>")
                r.tests.orEmpty().forEach { t ->
                    val css = if (t.verdict == "PASSED") "ok" else if (t.verdict == "NOT_RUN") "muted" else "bad"
                    val name = if (t.hidden) m("result.hiddenTest", arrayOf(t.index + 1)) else m("result.test", arrayOf(t.index + 1))
                    b.append("<tr><td>").append(escape(name)).append("</td>")
                        .append("<td class='").append(css).append("'>").append(escape(verdict(t.verdict, m))).append("</td>")
                        .append("<td>").append(t.timeMs).append(" ms</td>")
                        .append("<td>").append(if (isLocal) "—" else "${t.memoryKb / 1024} MB").append("</td></tr>")
                }
                b.append("</table>")
                r.tests.orEmpty().filter { !it.hidden && it.verdict != "PASSED" && it.verdict != "NOT_RUN" }.forEach { appendTestDetail(b, it, m) }
            }
        }
        return page(p, b.toString())
    }

    private fun appendDiagnostics(b: StringBuilder, items: List<Pair<Int, String>>, m: Messages) {
        if (items.isEmpty()) return
        b.append("<ul>")
        items.forEach { (line, message) ->
            b.append("<li>")
            if (line > 0) b.append("<a href='line:").append(line).append("'>").append(escape(m("result.line", arrayOf(line)))).append("</a> ")
            b.append(escape(message)).append("</li>")
        }
        b.append("</ul>")
    }

    private fun appendTestDetail(b: StringBuilder, t: GradedTest, m: Messages) {
        b.append("<h3>").append(escape(m("result.test", arrayOf(t.index + 1)))).append(" · ").append(escape(verdict(t.verdict, m))).append("</h3>")
        fun block(labelKey: String, text: String?) {
            if (text == null) return
            b.append("<div class='label'>").append(escape(m(labelKey, emptyArray()))).append("</div>")
            b.append("<pre>").append(escape(text.ifEmpty { " " })).append("</pre>")
        }
        block("statement.input", t.input)
        block("result.expected", t.expected)
        block("result.stdout", t.stdout)
        t.stderr?.takeIf { it.isNotBlank() }?.let { block("result.stderr", it) }
    }

    fun verdict(code: String?, m: Messages): String = m("verdict.${code ?: "NOT_RUN"}", emptyArray())
}
