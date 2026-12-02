package com.steelreed.ide.ui

import com.intellij.icons.AllIcons
import com.intellij.ide.BrowserUtil
import com.intellij.openapi.actionSystem.ActionManager
import com.intellij.openapi.actionSystem.DefaultActionGroup
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.project.Project
import com.intellij.openapi.ui.SimpleToolWindowPanel
import com.intellij.ui.ColoredTreeCellRenderer
import com.intellij.ui.SimpleTextAttributes
import com.intellij.ui.TreeSpeedSearch
import com.intellij.ui.components.ActionLink
import com.intellij.ui.components.JBLabel
import com.intellij.ui.components.JBScrollPane
import com.intellij.ui.treeStructure.Tree
import com.intellij.util.ui.JBUI
import com.intellij.util.ui.UIUtil
import com.intellij.util.ui.tree.TreeUtil
import com.steelreed.ide.SteelReedBundle.message
import com.steelreed.ide.SteelReedProject
import com.steelreed.ide.api.ApiException
import com.steelreed.ide.api.ExerciseSummary
import com.steelreed.ide.api.SessionInfo
import com.steelreed.ide.session.SteelReedSession
import com.steelreed.ide.settings.SteelReedSettings
import java.awt.BorderLayout
import java.awt.CardLayout
import java.awt.GridBagConstraints
import java.awt.GridBagLayout
import java.awt.event.KeyAdapter
import java.awt.event.KeyEvent
import java.awt.event.MouseAdapter
import java.awt.event.MouseEvent
import javax.swing.JButton
import javax.swing.JPanel
import javax.swing.JTree
import javax.swing.SwingConstants
import javax.swing.tree.DefaultMutableTreeNode
import javax.swing.tree.DefaultTreeModel

/** "Exercises" tab: sign-in screen when there is no token, otherwise the catalog grouped by topic. */
class ExercisesPanel(private val project: Project) : SimpleToolWindowPanel(true, true) {
    private val cards = CardLayout()
    private val body = JPanel(cards)
    private val root = DefaultMutableTreeNode()
    private val model = DefaultTreeModel(root)
    private val tree = Tree(model)
    private val header = JBLabel().apply { border = JBUI.Borders.empty(6, 8); foreground = UIUtil.getContextHelpForeground() }
    private val message = JBLabel("", SwingConstants.CENTER)
    private var session: SessionInfo? = null

    init {
        val group = ActionManager.getInstance().getAction("SteelReed.ToolbarGroup") as DefaultActionGroup
        toolbar = ActionManager.getInstance().createActionToolbar("SteelReedExercises", group, true).also { it.targetComponent = this }.component

        tree.isRootVisible = false
        tree.showsRootHandles = true
        tree.cellRenderer = Renderer()
        TreeSpeedSearch.installOn(tree, false) { path ->
            when (val value = (path.lastPathComponent as? DefaultMutableTreeNode)?.userObject) {
                is ExerciseSummary -> value.title
                is String -> value
                else -> ""
            }
        }
        tree.addMouseListener(object : MouseAdapter() {
            override fun mouseClicked(e: MouseEvent) {
                if (e.clickCount == 2) openSelected()
            }
        })
        tree.addKeyListener(object : KeyAdapter() {
            override fun keyPressed(e: KeyEvent) {
                if (e.keyCode == KeyEvent.VK_ENTER) openSelected()
            }
        })

        val list = JPanel(BorderLayout()).apply {
            add(header, BorderLayout.NORTH)
            add(JBScrollPane(tree).apply { border = JBUI.Borders.empty() }, BorderLayout.CENTER)
        }
        body.add(signedOutView(), CARD_SIGNED_OUT)
        body.add(JPanel(BorderLayout()).apply { add(message, BorderLayout.CENTER) }, CARD_MESSAGE)
        body.add(list, CARD_LIST)
        setContent(body)

        ApplicationManager.getApplication().messageBus.connect(project).subscribe(SteelReedSession.TOPIC, SteelReedSession.Listener { reload() })
        reload()
    }

    private fun signedOutView(): JPanel {
        val panel = JPanel(GridBagLayout())
        val c = GridBagConstraints().apply { gridx = 0; insets = JBUI.insets(4) }
        panel.add(JBLabel(message("signedOut.title")).apply { font = JBUI.Fonts.label().asBold() }, c)
        panel.add(JBLabel("<html><div style='text-align:center'>${message("signedOut.body")}</div></html>").apply {
            foreground = UIUtil.getContextHelpForeground()
        }, c)
        panel.add(JButton(message("action.signIn")).apply { addActionListener { SignInDialog(project).show() } }, c)
        panel.add(ActionLink(message("signIn.createToken")) { BrowserUtil.browse(SteelReedSettings.get().baseUrl + "/me/ide/") }, c)
        return panel
    }

    /** Re-reads the session and the catalog (after sign-in, a submission or a settings change). */
    fun reload() {
        showMessage(message("task.loading"))
        ApplicationManager.getApplication().executeOnPooledThread {
            val sessionService = SteelReedSession.get()
            val api = sessionService.api()
            if (api == null) {
                ApplicationManager.getApplication().invokeLater({ cards.show(body, CARD_SIGNED_OUT) }, project.disposed)
                return@executeOnPooledThread
            }
            try {
                val info = sessionService.refresh()
                val exercises = api.exercises(SteelReedSettings.get().contentLocale)
                ApplicationManager.getApplication().invokeLater({ showList(info, exercises) }, project.disposed)
            } catch (e: ApiException) {
                ApplicationManager.getApplication().invokeLater({
                    if (e.isUnauthenticated) cards.show(body, CARD_SIGNED_OUT) else showMessage(message("error.loadFailed"))
                    SteelReedProject.get(project).handleError(e)
                }, project.disposed)
            }
        }
    }

    private fun showMessage(text: String) {
        message.text = text
        cards.show(body, CARD_MESSAGE)
    }

    private fun showList(info: SessionInfo?, exercises: List<ExerciseSummary>) {
        session = info
        val solved = exercises.count { it.solved }
        header.text = message(
            if (info?.pro == true) "list.headerPro" else "list.header",
            info?.name ?: "",
            solved,
            exercises.size,
        )
        root.removeAllChildren()
        exercises.groupBy { it.topic ?: "other" }.toSortedMap().forEach { (topic, items) ->
            val topicNode = DefaultMutableTreeNode(topicTitle(topic))
            items.forEach { topicNode.add(DefaultMutableTreeNode(it)) }
            root.add(topicNode)
        }
        model.reload()
        TreeUtil.expandAll(tree)
        cards.show(body, CARD_LIST)
    }

    private fun openSelected() {
        val exercise = (tree.lastSelectedPathComponent as? DefaultMutableTreeNode)?.userObject as? ExerciseSummary ?: return
        SteelReedProject.get(project).openExercise(exercise.slug, exercise.title)
    }

    private fun topicTitle(topic: String) =
        topic.split('-').joinToString(" ") { part -> part.replaceFirstChar { it.uppercase() } }

    private inner class Renderer : ColoredTreeCellRenderer() {
        override fun customizeCellRenderer(tree: JTree, value: Any?, selected: Boolean, expanded: Boolean, leaf: Boolean, row: Int, hasFocus: Boolean) {
            when (val item = (value as? DefaultMutableTreeNode)?.userObject) {
                is String -> {
                    icon = AllIcons.Nodes.Folder
                    append(item, SimpleTextAttributes.REGULAR_BOLD_ATTRIBUTES)
                }
                is ExerciseSummary -> {
                    val locked = item.isPro && session?.pro != true
                    icon = when {
                        item.solved -> AllIcons.RunConfigurations.TestPassed
                        locked -> AllIcons.Nodes.Locked
                        else -> AllIcons.FileTypes.Java
                    }
                    append(item.title, if (locked) SimpleTextAttributes.GRAYED_ATTRIBUTES else SimpleTextAttributes.REGULAR_ATTRIBUTES)
                    val meta = listOfNotNull(
                        item.difficulty?.let { message("difficulty.$it") },
                        item.minutes.takeIf { it > 0 }?.let { message("statement.minutes", it) },
                        if (item.isPro) "Pro" else null,
                    ).joinToString(" · ")
                    if (meta.isNotEmpty()) append("  $meta", SimpleTextAttributes.GRAYED_SMALL_ATTRIBUTES)
                    toolTipText = if (locked) message("list.lockedTooltip") else null
                }
            }
        }
    }

    companion object {
        private const val CARD_SIGNED_OUT = "signed-out"
        private const val CARD_MESSAGE = "message"
        private const val CARD_LIST = "list"
    }
}
