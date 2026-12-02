package com.steelreed.ide.ui

import com.intellij.openapi.fileEditor.FileEditor
import com.intellij.openapi.project.DumbAware
import com.intellij.openapi.project.Project
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.ui.EditorNotificationPanel
import com.intellij.ui.EditorNotificationProvider
import com.steelreed.ide.SteelReedBundle.message
import com.steelreed.ide.SteelReedProject
import com.steelreed.ide.api.RunMode
import java.util.function.Function
import javax.swing.JComponent

/** Bar above a SteelReed Main.java: exercise title and the Run / Submit / Statement / Solution buttons. */
class ExerciseBannerProvider : EditorNotificationProvider, DumbAware {
    override fun collectNotificationData(project: Project, file: VirtualFile): Function<in FileEditor, out JComponent?>? {
        val service = SteelReedProject.get(project)
        val slug = service.slugOf(file) ?: return null
        return Function { _ ->
            EditorNotificationPanel(EditorNotificationPanel.Status.Info).apply {
                text = "SteelReed · " + (service.detail(slug)?.title ?: slug)
                createActionLabel(message("banner.run")) { service.run(file, RunMode.RUN) }
                createActionLabel(message("banner.submit")) { service.run(file, RunMode.SUBMIT) }
                createActionLabel(message("action.statement")) { service.loadStatement(slug) }
                createActionLabel(message("action.solution")) { service.showSolution(slug) }
            }
        }
    }
}
