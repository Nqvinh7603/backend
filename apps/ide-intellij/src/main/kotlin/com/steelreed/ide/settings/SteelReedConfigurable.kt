package com.steelreed.ide.settings

import com.intellij.openapi.fileChooser.FileChooserDescriptorFactory
import com.intellij.openapi.options.Configurable
import com.intellij.openapi.options.ConfigurationException
import com.intellij.openapi.ui.ComboBox
import com.intellij.openapi.ui.TextFieldWithBrowseButton
import com.intellij.ui.components.JBTextField
import com.intellij.util.ui.FormBuilder
import com.steelreed.ide.SteelReedBundle.message
import com.steelreed.ide.SteelReedBundle
import com.steelreed.ide.Workspace
import com.steelreed.ide.api.SteelReedApi
import com.steelreed.ide.session.SteelReedSession
import javax.swing.DefaultListCellRenderer
import javax.swing.JComponent
import javax.swing.JList

/** Settings > Tools > SteelReed: server address, exercise folder, language. */
class SteelReedConfigurable : Configurable {
    private val baseUrl = JBTextField()
    private val folder = TextFieldWithBrowseButton()
    private val language = ComboBox(arrayOf("auto", "vi", "en"))

    override fun getDisplayName(): String = "SteelReed"

    override fun createComponent(): JComponent {
        folder.addBrowseFolderListener(null, FileChooserDescriptorFactory.createSingleFolderDescriptor().withTitle(message("settings.folder")))
        folder.textField.let { (it as? JBTextField)?.emptyText?.text = Workspace.defaultDir() }
        language.renderer = object : DefaultListCellRenderer() {
            override fun getListCellRendererComponent(list: JList<*>?, value: Any?, index: Int, isSelected: Boolean, cellHasFocus: Boolean) =
                super.getListCellRendererComponent(list, message("settings.language.$value"), index, isSelected, cellHasFocus)
        }
        return FormBuilder.createFormBuilder()
            .addLabeledComponent(message("settings.server"), baseUrl)
            .addLabeledComponent(message("settings.folder"), folder)
            .addLabeledComponent(message("settings.language"), language)
            .addComponentFillVertically(javax.swing.JPanel(), 0)
            .panel
    }

    override fun isModified(): Boolean {
        val s = SteelReedSettings.get().state
        return baseUrl.text.trim() != s.baseUrl || folder.text.trim() != s.workspaceDir || language.selectedItem != s.language
    }

    override fun apply() {
        val url = baseUrl.text.trim().trimEnd('/').ifEmpty { SteelReedSettings.DEFAULT_BASE_URL }
        if (!SteelReedApi.isAllowedBaseUrl(url)) throw ConfigurationException(message("settings.serverInvalid"))
        val s = SteelReedSettings.get().state
        val serverChanged = url != s.baseUrl
        s.baseUrl = url
        s.workspaceDir = folder.text.trim()
        s.language = language.selectedItem as String
        SteelReedBundle.use(s.language)
        // A token belongs to one server: changing the server signs out.
        if (serverChanged) SteelReedSession.get().signOut() else SteelReedSession.get().notifyChanged()
    }

    override fun reset() {
        val s = SteelReedSettings.get().state
        baseUrl.text = s.baseUrl
        folder.text = s.workspaceDir
        language.selectedItem = s.language
    }
}
