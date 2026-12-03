package com.steelreed.ide.ui

import com.intellij.ui.JBColor
import com.intellij.util.ui.JBUI
import com.intellij.util.ui.UIUtil
import java.awt.Component
import java.awt.Font
import java.awt.Graphics
import java.awt.Graphics2D
import java.awt.RenderingHints
import javax.swing.Icon

/**
 * Toolbar icon that draws "VI" or "EN" (the language in use). Plain Swing painting, so it works the same on every
 * supported IDE (2024.1+), where a toolbar has no portable way to show an action's text instead of its icon.
 */
class LanguageIcon(private val label: String) : Icon {
    private val size = JBUI.scale(16)

    override fun getIconWidth() = size

    override fun getIconHeight() = size

    override fun paintIcon(c: Component?, g: Graphics, x: Int, y: Int) {
        val g2 = g.create() as Graphics2D
        try {
            g2.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON)
            g2.font = UIUtil.getLabelFont().deriveFont(Font.BOLD, JBUI.scale(10).toFloat())
            g2.color = c?.foreground ?: JBColor.foreground()
            val metrics = g2.fontMetrics
            val textX = x + (size - metrics.stringWidth(label)) / 2
            val textY = y + (size - metrics.height) / 2 + metrics.ascent
            g2.drawString(label, textX, textY)
        } finally {
            g2.dispose()
        }
    }
}
