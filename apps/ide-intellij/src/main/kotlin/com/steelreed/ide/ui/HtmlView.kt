package com.steelreed.ide.ui

import com.intellij.ide.BrowserUtil
import com.intellij.openapi.editor.colors.EditorColorsManager
import com.intellij.ui.JBColor
import com.intellij.ui.components.JBScrollPane
import com.intellij.util.ui.HTMLEditorKitBuilder
import com.intellij.util.ui.JBUI
import com.intellij.util.ui.UIUtil
import com.steelreed.ide.render.Palette
import java.awt.Color
import javax.swing.JEditorPane
import javax.swing.event.HyperlinkEvent

/** Read-only HTML pane for the statement and results; `line:N` links call [onLine], web links open the browser. */
class HtmlView(private val onLine: (Int) -> Unit = {}) {
    private val pane = JEditorPane().apply {
        isEditable = false
        editorKit = HTMLEditorKitBuilder().withWordWrapViewFactory().build()
        border = JBUI.Borders.empty()
        addHyperlinkListener { e ->
            if (e.eventType != HyperlinkEvent.EventType.ACTIVATED) return@addHyperlinkListener
            val target = e.description ?: return@addHyperlinkListener
            when {
                target.startsWith("line:") -> target.removePrefix("line:").toIntOrNull()?.let(onLine)
                target.startsWith("https://") || target.startsWith("http://") -> BrowserUtil.browse(target)
            }
        }
    }

    val component = JBScrollPane(pane).apply { border = JBUI.Borders.empty() }

    fun show(html: String) {
        pane.text = html
        pane.background = UIUtil.getPanelBackground()
        pane.caretPosition = 0
    }

    companion object {
        private fun hex(c: Color) = String.format("#%02x%02x%02x", c.red, c.green, c.blue)

        /** Colors and fonts of the current theme, read at render time so a theme switch applies to the next page. */
        fun palette(): Palette {
            val dark = !JBColor.isBright()
            val scheme = EditorColorsManager.getInstance().globalScheme
            return Palette(
                foreground = hex(UIUtil.getLabelForeground()),
                muted = hex(UIUtil.getContextHelpForeground()),
                border = hex(JBColor.border()),
                codeBackground = if (dark) "#2b2d30" else "#f3f4f6",
                success = if (dark) "#5fb865" else "#1a7f37",
                error = if (dark) "#f0605d" else "#cf222e",
                warning = if (dark) "#d6ae58" else "#9a6700",
                link = hex(JBUI.CurrentTheme.Link.Foreground.ENABLED),
                fontFamily = UIUtil.getLabelFont().family,
                codeFontFamily = scheme.editorFontName,
                fontSize = UIUtil.getLabelFont().size,
            )
        }
    }
}
