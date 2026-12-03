package com.steelreed.ide.settings

import com.intellij.openapi.fileChooser.FileChooser
import com.intellij.openapi.fileChooser.FileChooserDescriptorFactory
import com.intellij.openapi.vfs.LocalFileSystem
import com.intellij.openapi.options.Configurable
import com.intellij.openapi.project.ProjectManager
import com.intellij.openapi.options.ConfigurationException
import com.intellij.openapi.ui.ComboBox
import com.intellij.openapi.ui.TextFieldWithBrowseButton
import com.intellij.ui.components.JBTextField
import com.intellij.util.ui.FormBuilder
import com.steelreed.ide.SteelReedBundle
import com.steelreed.ide.SteelReedBundle.message
import com.steelreed.ide.SteelReedProject
import com.steelreed.ide.Workspace
import com.steelreed.ide.api.SteelReedApi
import com.steelreed.ide.local.Jdk
import com.steelreed.ide.session.SteelReedSession
import java.nio.file.Path
import javax.swing.DefaultListCellRenderer
import javax.swing.JComponent
import javax.swing.JList

/** Settings > Tools > SteelReed: server address, exercise folder, language, where "Run examples" runs, JDK. */
class SteelReedConfigurable : Configurable {
    private val baseUrl = JBTextField()
    private val folder = TextFieldWithBrowseButton()
    private val language = ComboBox(arrayOf("auto", "vi", "en"))
    private val runLocation = ComboBox(arrayOf(SteelReedSettings.RUN_LOCAL, SteelReedSettings.RUN_SERVER))
    private val jdk = TextFieldWithBrowseButton()

    override fun getDisplayName(): String = "SteelReed"

    // FileChooser.chooseFile exists on every supported IDE (2024.1+); the (project, descriptor) overload of
    // addBrowseFolderListener only appeared later, and the older 4-argument one is deprecated.
    private fun browseFolder(field: TextFieldWithBrowseButton, title: String) {
        field.addActionListener {
            val descriptor = FileChooserDescriptorFactory.createSingleFolderDescriptor().withTitle(title)
            val current = field.text.takeIf { it.isNotBlank() }?.let { LocalFileSystem.getInstance().findFileByPath(it) }
            FileChooser.chooseFile(descriptor, null, field, current) { file -> field.text = file.path }
        }
    }

    override fun createComponent(): JComponent {
        browseFolder(folder, message("settings.folder"))
        folder.textField.let { (it as? JBTextField)?.emptyText?.text = Workspace.defaultDir() }
        browseFolder(jdk, message("settings.jdk"))
        jdk.textField.let { (it as? JBTextField)?.emptyText?.text = message("settings.jdk.auto") }
        language.renderer = object : DefaultListCellRenderer() {
            override fun getListCellRendererComponent(list: JList<*>?, value: Any?, index: Int, isSelected: Boolean, cellHasFocus: Boolean) =
                super.getListCellRendererComponent(list, message("settings.language.$value"), index, isSelected, cellHasFocus)
        }
        runLocation.renderer = object : DefaultListCellRenderer() {
            override fun getListCellRendererComponent(list: JList<*>?, value: Any?, index: Int, isSelected: Boolean, cellHasFocus: Boolean) =
                super.getListCellRendererComponent(list, message("settings.runLocation.$value"), index, isSelected, cellHasFocus)
        }
        return FormBuilder.createFormBuilder()
            .addLabeledComponent(message("settings.server"), baseUrl)
            .addLabeledComponent(message("settings.folder"), folder)
            .addLabeledComponent(message("settings.language"), language)
            .addLabeledComponent(message("settings.runLocation"), runLocation)
            .addLabeledComponent(message("settings.jdk"), jdk)
            .addComponentFillVertically(javax.swing.JPanel(), 0)
            .panel
    }

    override fun isModified(): Boolean {
        val s = SteelReedSettings.get().state
        return baseUrl.text.trim() != s.baseUrl || folder.text.trim() != s.workspaceDir || language.selectedItem != s.language ||
            runLocation.selectedItem != s.runLocation || jdk.text.trim() != s.jdkPath
    }

    override fun apply() {
        val url = baseUrl.text.trim().trimEnd('/').ifEmpty { SteelReedSettings.DEFAULT_BASE_URL }
        if (!SteelReedApi.isAllowedBaseUrl(url)) throw ConfigurationException(message("settings.serverInvalid"))
        val jdkHome = jdk.text.trim()
        if (jdkHome.isNotEmpty()) {
            val found = Jdk.fromHome(Path.of(jdkHome), "settings") ?: throw ConfigurationException(message("settings.jdkInvalid"))
            if (found.major < Jdk.MIN_MAJOR) throw ConfigurationException(message("settings.jdkTooOld", found.major, Jdk.MIN_MAJOR))
        }
        val s = SteelReedSettings.get().state
        val serverChanged = url != s.baseUrl
        s.baseUrl = url
        s.workspaceDir = folder.text.trim()
        val languageChanged = language.selectedItem != s.language
        s.language = language.selectedItem as String
        s.runLocation = runLocation.selectedItem as String
        s.jdkPath = jdkHome
        SteelReedBundle.use(s.language)
        if (languageChanged) ProjectManager.getInstance().openProjects.filterNot { it.isDisposed }.forEach { SteelReedProject.get(it).onLanguageChanged() }
        // A token belongs to one server: changing the server signs out.
        if (serverChanged) SteelReedSession.get().signOut() else SteelReedSession.get().notifyChanged()
    }

    override fun reset() {
        val s = SteelReedSettings.get().state
        baseUrl.text = s.baseUrl
        folder.text = s.workspaceDir
        language.selectedItem = s.language
        runLocation.selectedItem = s.runLocation
        jdk.text = s.jdkPath
    }
}
