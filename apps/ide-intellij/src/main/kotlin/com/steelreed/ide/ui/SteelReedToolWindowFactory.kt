package com.steelreed.ide.ui

import com.intellij.openapi.project.DumbAware
import com.intellij.openapi.project.Project
import com.intellij.openapi.wm.ToolWindow
import com.intellij.openapi.wm.ToolWindowFactory
import com.intellij.ui.content.ContentFactory
import com.steelreed.ide.SteelReedBundle.message
import com.steelreed.ide.SteelReedProject
import com.steelreed.ide.render.Html
import com.steelreed.ide.settings.SteelReedSettings
import javax.swing.JComponent

/** Tool window with three tabs: Exercises, Statement, Results. */
class SteelReedToolWindowFactory : ToolWindowFactory, DumbAware {
    override fun createToolWindowContent(project: Project, toolWindow: ToolWindow) {
        SteelReedSettings.get() // loads the saved language before the first label is created
        val service = SteelReedProject.get(project)
        val exercises = ExercisesPanel(project)
        service.exercisesPanel = exercises
        service.statementView.show(Html.page(HtmlView.palette(), "<p class='muted'>${Html.escape(message("statement.empty"))}</p>"))
        service.resultView.show(Html.page(HtmlView.palette(), "<p class='muted'>${Html.escape(message("result.empty"))}</p>"))
        add(toolWindow, exercises, message("tab.exercises"), SteelReedProject.TAB_EXERCISES)
        add(toolWindow, service.statementView.component, message("tab.statement"), SteelReedProject.TAB_STATEMENT)
        add(toolWindow, service.resultView.component, message("tab.results"), SteelReedProject.TAB_RESULTS)
    }

    private fun add(toolWindow: ToolWindow, component: JComponent, title: String, key: String) {
        val content = ContentFactory.getInstance().createContent(component, title, false)
        content.putUserData(SteelReedProject.TAB_KEY, key)
        content.isCloseable = false
        toolWindow.contentManager.addContent(content)
    }
}
