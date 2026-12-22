package com.steelreed.ide

import com.intellij.ide.BrowserUtil
import com.intellij.notification.NotificationAction
import com.intellij.notification.NotificationGroupManager
import com.intellij.notification.NotificationType
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.components.Service
import com.intellij.openapi.editor.Document
import com.intellij.openapi.editor.markup.EffectType
import com.intellij.openapi.editor.markup.HighlighterLayer
import com.intellij.openapi.editor.markup.HighlighterTargetArea
import com.intellij.openapi.editor.markup.MarkupModel
import com.intellij.openapi.editor.markup.RangeHighlighter
import com.intellij.openapi.editor.markup.TextAttributes
import com.intellij.openapi.editor.impl.DocumentMarkupModel
import com.intellij.openapi.fileEditor.FileDocumentManager
import com.intellij.openapi.fileEditor.OpenFileDescriptor
import com.intellij.openapi.fileTypes.FileTypeManager
import com.intellij.openapi.progress.ProgressIndicator
import com.intellij.openapi.progress.Task
import com.intellij.openapi.project.Project
import com.intellij.openapi.vfs.LocalFileSystem
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.openapi.wm.ToolWindowManager
import com.intellij.testFramework.LightVirtualFile
import com.intellij.ui.JBColor
import com.steelreed.ide.SteelReedBundle.message
import com.steelreed.ide.api.ApiException
import com.steelreed.ide.api.ExerciseDetail
import com.steelreed.ide.api.RunMode
import com.steelreed.ide.api.RunResponse
import com.steelreed.ide.api.SteelReedApi
import com.steelreed.ide.local.Jdk
import com.steelreed.ide.local.LocalRunner
import com.steelreed.ide.render.Html
import com.steelreed.ide.session.SteelReedSession
import com.steelreed.ide.settings.SteelReedSettings
import com.steelreed.ide.ui.ExercisesPanel
import com.steelreed.ide.ui.HtmlView
import com.steelreed.ide.ui.SignInDialog
import java.awt.Color
import java.nio.file.Path
import java.util.concurrent.ConcurrentHashMap

/** Per-project state: the tool window views, the exercises opened here and the last run's editor highlights. */
@Service(Service.Level.PROJECT)
class SteelReedProject(private val project: Project) {
    val statementView = HtmlView()
    val resultView = HtmlView { line -> lastRunFile?.let { jumpTo(it, line) } }
    var exercisesPanel: ExercisesPanel? = null

    private val details = ConcurrentHashMap<String, ExerciseDetail>()
    private val highlighters = mutableMapOf<Document, List<RangeHighlighter>>()
    private var lastRunFile: VirtualFile? = null
    // What the Statement and Results tabs show, so a language switch can redraw them in the new language.
    @Volatile
    private var statementSlug: String? = null
    private var redrawResult: (() -> String)? = null

    @Volatile
    var running = false
        private set

    private val messages: (String, Array<out Any>) -> String = { key, args -> message(key, *args) }

    fun slugOf(file: VirtualFile?): String? {
        if (file == null || !file.isInLocalFileSystem) return null
        return Workspace.slugOf(SteelReedSettings.get().workspace, Path.of(file.path))
    }

    fun detail(slug: String): ExerciseDetail? = details[slug]

    // ---- opening an exercise ------------------------------------------------------------------------------------

    fun openExercise(slug: String, title: String) {
        object : Task.Backgroundable(project, message("task.opening", title), true) {
            override fun run(indicator: ProgressIndicator) {
                val api = apiOrAskSignIn() ?: return
                val detail = api.exercise(slug, SteelReedSettings.get().contentLocale)
                details[slug] = detail
                if (detail.isLocked && !Workspace.hasCode(SteelReedSettings.get().workspace, slug)) {
                    // Nothing to write in yet: no blank Main.java, just say why and where to go.
                    notify(message("error.exerciseLocked", detail.title), NotificationType.INFORMATION,
                        message("error.seePlans") to { BrowserUtil.browse(SteelReedSettings.get().baseUrl + "/pro/") })
                    return
                }
                val path = Workspace.ensureFile(SteelReedSettings.get().workspace, slug, detail.starter)
                ApplicationManager.getApplication().invokeLater({
                    val file = LocalFileSystem.getInstance().refreshAndFindFileByNioFile(path) ?: return@invokeLater
                    OpenFileDescriptor(project, file).navigate(true)
                    showStatement(detail)
                }, project.disposed)
            }

            override fun onThrowable(error: Throwable) = handleError(error)
        }.queue()
    }

    /** Statement for a file reopened later (detail not cached in this session yet). */
    fun loadStatement(slug: String) {
        details[slug]?.let { showStatement(it); return }
        object : Task.Backgroundable(project, message("task.loading"), true) {
            override fun run(indicator: ProgressIndicator) {
                val api = apiOrAskSignIn() ?: return
                val detail = api.exercise(slug, SteelReedSettings.get().contentLocale)
                details[slug] = detail
                ApplicationManager.getApplication().invokeLater({ showStatement(detail) }, project.disposed)
            }

            override fun onThrowable(error: Throwable) = handleError(error)
        }.queue()
    }

    private fun showStatement(detail: ExerciseDetail, select: Boolean = true) {
        statementSlug = detail.slug
        statementView.show(Html.statement(HtmlView.palette(), detail, messages))
        if (select) selectTab(TAB_STATEMENT)
    }

    private fun showResult(render: () -> String) {
        redrawResult = render
        resultView.show(render())
    }

    /**
     * Language switched (toolbar VI/EN or Settings): tab titles, the statement (reloaded in the new locale from the
     * API) and the last result are redrawn at once; the exercise tree reloads through SteelReedSession.notifyChanged().
     */
    fun onLanguageChanged() {
        details.clear()
        ToolWindowManager.getInstance(project).getToolWindow(TOOL_WINDOW_ID)?.contentManager?.contents?.forEach { content ->
            when (content.getUserData(TAB_KEY)) {
                TAB_EXERCISES -> content.displayName = message("tab.exercises")
                TAB_STATEMENT -> content.displayName = message("tab.statement")
                TAB_RESULTS -> content.displayName = message("tab.results")
            }
        }
        val slug = statementSlug
        if (slug == null) {
            statementView.show(Html.page(HtmlView.palette(), "<p class='muted'>${Html.escape(message("statement.empty"))}</p>"))
        } else {
            object : Task.Backgroundable(project, message("task.loading"), true) {
                private var detail: ExerciseDetail? = null

                override fun run(indicator: ProgressIndicator) {
                    // Signed out: keep the old statement rather than popping the sign-in dialog on a language click.
                    val api = SteelReedSession.get().api() ?: return
                    detail = api.exercise(slug, SteelReedSettings.get().contentLocale).also { details[slug] = it }
                }

                override fun onSuccess() {
                    detail?.let { showStatement(it, select = false) }
                }

                override fun onThrowable(error: Throwable) = handleError(error)
            }.queue()
        }
        val render = redrawResult
        resultView.show(render?.invoke() ?: Html.page(HtmlView.palette(), "<p class='muted'>${Html.escape(message("result.empty"))}</p>"))
    }

    // ---- run and submit -------------------------------------------------------------------------------------------

    fun run(file: VirtualFile, mode: RunMode) {
        val slug = slugOf(file) ?: return
        if (running) return
        val document = FileDocumentManager.getInstance().getDocument(file) ?: return
        FileDocumentManager.getInstance().saveDocument(document)
        val source = document.text
        running = true
        lastRunFile = file
        clearHighlights(document)
        resultView.show(Html.page(HtmlView.palette(), "<p class='muted'>${Html.escape(message(if (mode == RunMode.RUN) "task.running" else "task.submitting"))}</p>"))
        selectTab(TAB_RESULTS)
        // Run examples on the member's JDK (owner, 02/12/2026); Submit always goes to the server (hidden tests, "solved").
        if (mode == RunMode.RUN && SteelReedSettings.get().runsLocally) runLocally(slug, document, source) else runOnServer(slug, mode, document, source)
    }

    /** Sandbox on the server: queue, poll, grade. Pro exercises need Pro here (403 pro_required). */
    private fun runOnServer(slug: String, mode: RunMode, document: Document, source: String) {
        running = true
        val title = message(if (mode == RunMode.RUN) "task.running" else "task.submitting")
        object : Task.Backgroundable(project, title, true) {
            var result: RunResponse? = null

            override fun run(indicator: ProgressIndicator) {
                val api = apiOrAskSignIn() ?: return
                indicator.isIndeterminate = true
                result = api.runAndWait(slug, mode, source, onUpdate = { r ->
                    indicator.text = if (r.status == "QUEUED" && r.queuePosition > 0) message("task.queued", r.queuePosition) else title
                }, isCancelled = { indicator.isCanceled })
            }

            override fun onSuccess() {
                val r = result ?: return
                showResult { Html.result(HtmlView.palette(), r, messages) }
                selectTab(TAB_RESULTS)
                highlight(document, r)
                val graded = r.result
                if (mode == RunMode.SUBMIT && graded?.accepted == true) {
                    notify(message("notify.accepted", detail(slug)?.title ?: slug), NotificationType.INFORMATION)
                    exercisesPanel?.reload()
                }
            }

            override fun onThrowable(error: Throwable) {
                resultView.show(Html.page(HtmlView.palette(), ""))
                handleError(error)
            }

            override fun onFinished() {
                running = false
            }
        }.queue()
    }

    /**
     * Examples on the member's JDK: no queue, no server load, also for Pro exercises (reading them is open; submitting
     * still needs Pro). Without a JDK 21+ it falls back to the server run, once telling the member why.
     */
    private fun runLocally(slug: String, document: Document, source: String) {
        object : Task.Backgroundable(project, message("task.runningLocal"), true) {
            var response: RunResponse? = null
            var jdk: Jdk? = null
            var fallback = false

            override fun run(indicator: ProgressIndicator) {
                val settings = SteelReedSettings.get()
                val found = Jdk.locate(settings.state.jdkPath, projectSdk(), System.getenv("JAVA_HOME"), System.getenv("PATH"))
                if (found == null || found.major < Jdk.MIN_MAJOR) {
                    if (!fallbackNotified) {
                        fallbackNotified = true
                        val text = if (found == null) message("local.noJdk", Jdk.MIN_MAJOR) else message("local.jdkTooOld", found.major, Jdk.MIN_MAJOR)
                        notify(text, NotificationType.INFORMATION, message("action.settings") to {
                            com.intellij.openapi.options.ShowSettingsUtil.getInstance().showSettingsDialog(project, com.steelreed.ide.settings.SteelReedConfigurable::class.java)
                        })
                    }
                    fallback = true
                    return
                }
                jdk = found
                // Examples and limits come from the API (signed in), cached once the exercise was opened.
                val detail = details[slug]
                    ?: apiOrAskSignIn()?.exercise(slug, settings.contentLocale)?.also { details[slug] = it }
                    ?: return
                indicator.text = message("task.runningLocalJdk", found.major)
                val graded = LocalRunner.run(found, source, detail.examples.orEmpty(), detail.timeLimitMs, detail.memoryMb) { indicator.isCanceled }
                response = RunResponse(exercise = slug, mode = RunMode.RUN, status = "DONE", result = graded)
            }

            override fun onSuccess() {
                if (fallback) {
                    runOnServer(slug, RunMode.RUN, document, source)
                    return
                }
                val r = response ?: return
                val major = jdk?.major ?: Jdk.SERVER_MAJOR
                val hint = if (r.result?.compiled == false && major < Jdk.SERVER_MAJOR) message("local.olderJdkHint", major, Jdk.SERVER_MAJOR) else null
                showResult { Html.result(HtmlView.palette(), r, messages, badge = message("local.badge", major), hint = hint) }
                selectTab(TAB_RESULTS)
                highlight(document, r)
            }

            override fun onThrowable(error: Throwable) {
                resultView.show(Html.page(HtmlView.palette(), ""))
                handleError(error)
            }

            override fun onFinished() {
                if (!fallback) running = false
            }
        }.queue()
    }

    /** The project SDK as (home, version string) when it is a Java SDK; read on any thread. */
    private fun projectSdk(): Pair<String, String?>? = ApplicationManager.getApplication().runReadAction(
        com.intellij.openapi.util.Computable<Pair<String, String?>?> {
            val sdk = com.intellij.openapi.roots.ProjectRootManager.getInstance(project).projectSdk
            val home = sdk?.homePath
            if (sdk == null || home == null || sdk.sdkType.name != "JavaSDK") null else home to sdk.versionString
        },
    )

    @Volatile
    private var fallbackNotified = false

    private fun highlight(document: Document, run: RunResponse) {
        val diagnostics = run.result?.diagnostics.orEmpty().filter { it.line in 1..document.lineCount }
        if (diagnostics.isEmpty()) return
        val markup: MarkupModel = DocumentMarkupModel.forDocument(document, project, true)
        val error = JBColor(Color(0xCF222E), Color(0xF0605D))
        val warning = JBColor(Color(0x9A6700), Color(0xD6AE58))
        highlighters[document] = diagnostics.map { d ->
            val color = if (d.severity?.lowercase() == "warning") warning else error
            val attributes = TextAttributes(null, null, color, EffectType.WAVE_UNDERSCORE, 0).apply { errorStripeColor = color }
            val start = document.getLineStartOffset(d.line - 1)
            val end = document.getLineEndOffset(d.line - 1)
            markup.addRangeHighlighter(start, end, HighlighterLayer.ERROR, attributes, HighlighterTargetArea.EXACT_RANGE).apply {
                errorStripeTooltip = d.message
            }
        }
        lastRunFile?.let { jumpTo(it, diagnostics.first().line) }
    }

    fun clearHighlights(document: Document) {
        highlighters.remove(document)?.forEach { if (it.isValid) it.dispose() }
    }

    private fun jumpTo(file: VirtualFile, line: Int) {
        OpenFileDescriptor(project, file, (line - 1).coerceAtLeast(0), 0).navigate(true)
    }

    // ---- solution ------------------------------------------------------------------------------------------------

    fun showSolution(slug: String) {
        object : Task.Backgroundable(project, message("task.solution"), true) {
            override fun run(indicator: ProgressIndicator) {
                val api = apiOrAskSignIn() ?: return
                val solution = api.solution(slug)
                ApplicationManager.getApplication().invokeLater({
                    val type = FileTypeManager.getInstance().getFileTypeByExtension("java")
                    val file = LightVirtualFile("Solution-$slug.java", type, solution.source).apply { isWritable = false }
                    OpenFileDescriptor(project, file).navigate(true)
                }, project.disposed)
            }

            override fun onThrowable(error: Throwable) = handleError(error)
        }.queue()
    }

    // ---- shared helpers ------------------------------------------------------------------------------------------

    /** API client, or asks the member to sign in (on the EDT) and returns null. Background thread. */
    private fun apiOrAskSignIn(): SteelReedApi? {
        val api = SteelReedSession.get().api()
        if (api == null) {
            ApplicationManager.getApplication().invokeLater({ SignInDialog(project).show() }, project.disposed)
        }
        return api
    }

    fun handleError(error: Throwable) {
        val e = error as? ApiException
        when {
            e == null -> notify(message("error.generic", error.message ?: error.javaClass.simpleName), NotificationType.ERROR)
            e.code == "cancelled" -> Unit
            e.isUnauthenticated -> {
                SteelReedSession.get().forgetRejectedToken()
                notify(message("error.unauthenticated"), NotificationType.WARNING, message("action.signIn") to { SignInDialog(project).show() })
            }
            e.isProRequired -> notify(message("error.proRequired"), NotificationType.INFORMATION,
                message("error.seePlans") to { BrowserUtil.browse(SteelReedSettings.get().baseUrl + "/pro/") })
            e.code == "solution_locked" -> notify(message("error.solutionLocked"), NotificationType.INFORMATION)
            e.isRateLimited -> notify(e.retryAfterSeconds?.let { message("error.rateLimitedFor", it) } ?: message("error.rateLimited"), NotificationType.WARNING)
            e.code == "timeout" -> notify(message("error.timeout"), NotificationType.WARNING)
            e.code == "network" -> notify(message("error.network", e.message ?: ""), NotificationType.ERROR)
            e.code == "not_found" -> notify(message("error.notFound"), NotificationType.WARNING)
            else -> notify(message("error.generic", e.message ?: e.code), NotificationType.ERROR)
        }
    }

    fun notify(text: String, type: NotificationType, action: Pair<String, () -> Unit>? = null) {
        val notification = NotificationGroupManager.getInstance().getNotificationGroup("SteelReed").createNotification(text, type)
        action?.let { (label, run) -> notification.addAction(NotificationAction.createSimpleExpiring(label, run)) }
        notification.notify(project)
    }

    fun selectTab(name: String) {
        val window = ToolWindowManager.getInstance(project).getToolWindow(TOOL_WINDOW_ID) ?: return
        val content = window.contentManager.contents.firstOrNull { it.getUserData(TAB_KEY) == name } ?: return
        window.contentManager.setSelectedContent(content)
        window.show()
    }

    companion object {
        const val TOOL_WINDOW_ID = "SteelReed"
        const val TAB_EXERCISES = "exercises"
        const val TAB_STATEMENT = "statement"
        const val TAB_RESULTS = "results"
        val TAB_KEY = com.intellij.openapi.util.Key.create<String>("steelreed.tab")

        fun get(project: Project): SteelReedProject = project.getService(SteelReedProject::class.java)
    }
}
