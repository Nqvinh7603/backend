package com.steelreed.ide.actions

import com.intellij.openapi.actionSystem.ActionUpdateThread
import com.intellij.openapi.actionSystem.AnAction
import com.intellij.openapi.actionSystem.AnActionEvent
import com.intellij.openapi.actionSystem.CommonDataKeys
import com.intellij.openapi.project.ProjectManager
import com.intellij.openapi.options.ShowSettingsUtil
import com.intellij.openapi.project.DumbAware
import com.steelreed.ide.LanguageToggle
import com.steelreed.ide.SteelReedBundle
import com.steelreed.ide.SteelReedBundle.message
import com.steelreed.ide.SteelReedProject
import com.steelreed.ide.api.RunMode
import com.steelreed.ide.session.SteelReedSession
import com.steelreed.ide.settings.SteelReedConfigurable
import com.steelreed.ide.settings.SteelReedSettings
import com.steelreed.ide.ui.LanguageIcon
import com.steelreed.ide.ui.SignInDialog
import java.util.concurrent.ConcurrentHashMap

/** Texts come from SteelReedBundle at update time, so they follow the plugin's own vi/en setting. */
abstract class SteelReedAction(private val textKey: String, private val descriptionKey: String? = null) : AnAction(), DumbAware {
    override fun getActionUpdateThread() = ActionUpdateThread.BGT

    override fun update(e: AnActionEvent) {
        e.presentation.text = message(textKey)
        descriptionKey?.let { e.presentation.description = message(it) }
    }
}

/** Run and Submit: enabled only in `<workspace>/<slug>/Main.java`, so Ctrl/Cmd+Enter keeps its usual meaning elsewhere. */
abstract class ExerciseFileAction(textKey: String, descriptionKey: String) : SteelReedAction(textKey, descriptionKey) {
    override fun update(e: AnActionEvent) {
        super.update(e)
        val project = e.project
        val file = e.getData(CommonDataKeys.VIRTUAL_FILE)
        val applies = project != null && SteelReedProject.get(project).slugOf(file) != null
        e.presentation.isEnabledAndVisible = applies
        if (applies) e.presentation.isEnabled = !SteelReedProject.get(project!!).running
    }
}

class RunExamplesAction : ExerciseFileAction("action.run", "action.run.description") {
    override fun actionPerformed(e: AnActionEvent) {
        val file = e.getData(CommonDataKeys.VIRTUAL_FILE) ?: return
        SteelReedProject.get(e.project ?: return).run(file, RunMode.RUN)
    }
}

class SubmitAction : ExerciseFileAction("action.submit", "action.submit.description") {
    override fun actionPerformed(e: AnActionEvent) {
        val file = e.getData(CommonDataKeys.VIRTUAL_FILE) ?: return
        SteelReedProject.get(e.project ?: return).run(file, RunMode.SUBMIT)
    }
}

class ShowStatementAction : ExerciseFileAction("action.statement", "action.statement.description") {
    override fun actionPerformed(e: AnActionEvent) {
        val project = e.project ?: return
        val slug = SteelReedProject.get(project).slugOf(e.getData(CommonDataKeys.VIRTUAL_FILE)) ?: return
        SteelReedProject.get(project).loadStatement(slug)
    }
}

class ShowSolutionAction : ExerciseFileAction("action.solution", "action.solution.description") {
    override fun actionPerformed(e: AnActionEvent) {
        val project = e.project ?: return
        val slug = SteelReedProject.get(project).slugOf(e.getData(CommonDataKeys.VIRTUAL_FILE)) ?: return
        SteelReedProject.get(project).showSolution(slug)
    }
}

class RefreshAction : SteelReedAction("action.refresh") {
    override fun actionPerformed(e: AnActionEvent) {
        SteelReedProject.get(e.project ?: return).exercisesPanel?.reload()
    }
}

class SignInAction : SteelReedAction("action.signIn") {
    override fun update(e: AnActionEvent) {
        super.update(e)
        e.presentation.isVisible = SteelReedSession.get().info == null
    }

    override fun actionPerformed(e: AnActionEvent) {
        SignInDialog(e.project).show()
    }
}

class SignOutAction : SteelReedAction("action.signOut") {
    override fun update(e: AnActionEvent) {
        super.update(e)
        e.presentation.isVisible = SteelReedSession.get().info != null
    }

    override fun actionPerformed(e: AnActionEvent) {
        SteelReedSession.get().signOut()
    }
}

class OpenSettingsAction : SteelReedAction("action.settings") {
    override fun actionPerformed(e: AnActionEvent) {
        ShowSettingsUtil.getInstance().showSettingsDialog(e.project, SteelReedConfigurable::class.java)
    }
}

/**
 * Toolbar "VI" / "EN": shows the language in use; a click switches the plugin texts and the exercise content
 * (titles, statements via ?locale=) to the other language, saves it as the explicit Settings choice and redraws
 * the tree, statement and results in every open project.
 */
class ToggleLanguageAction : SteelReedAction("action.language", "action.language.description") {
    private val icons = ConcurrentHashMap<String, LanguageIcon>()

    override fun update(e: AnActionEvent) {
        super.update(e)
        val label = LanguageToggle.label(SteelReedBundle.language)
        // The icon draws the language in use; the tooltip reads "VI · Ngôn ngữ: Tiếng Việt / English".
        e.presentation.text = "$label · ${message("action.language")}"
        e.presentation.icon = icons.getOrPut(label) { LanguageIcon(label) }
    }

    override fun actionPerformed(e: AnActionEvent) {
        val state = SteelReedSettings.get().state
        val next = LanguageToggle.toggle(state.language, SteelReedBundle.language)
        state.language = next
        SteelReedBundle.use(next)
        ProjectManager.getInstance().openProjects.filterNot { it.isDisposed }.forEach { SteelReedProject.get(it).onLanguageChanged() }
        SteelReedSession.get().notifyChanged()
    }
}
