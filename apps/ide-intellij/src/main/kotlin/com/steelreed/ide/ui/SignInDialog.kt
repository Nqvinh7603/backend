package com.steelreed.ide.ui

import com.intellij.ide.BrowserUtil
import com.intellij.openapi.progress.ProgressManager
import com.intellij.openapi.project.Project
import com.intellij.openapi.ui.DialogWrapper
import com.intellij.openapi.ui.ValidationInfo
import com.intellij.ui.components.ActionLink
import com.intellij.ui.components.JBLabel
import com.intellij.ui.components.JBPasswordField
import com.intellij.util.ui.FormBuilder
import com.intellij.util.ui.JBUI
import com.steelreed.ide.SteelReedBundle.message
import com.steelreed.ide.api.ApiException
import com.steelreed.ide.api.SteelReedApi
import com.steelreed.ide.session.SteelReedSession
import com.steelreed.ide.settings.SteelReedSettings
import javax.swing.JComponent

/** Paste a personal token from /me/ide/; it is checked with the server before it is stored. */
class SignInDialog(project: Project?) : DialogWrapper(project) {
    private val field = JBPasswordField().apply { columns = 36 }

    init {
        title = message("signIn.title")
        setOKButtonText(message("signIn.ok"))
        init()
    }

    override fun createCenterPanel(): JComponent {
        val tokenPage = SteelReedSettings.get().baseUrl + "/me/ide/"
        val hint = JBLabel(message("signIn.hint")).apply { setCopyable(false); foreground = JBUI.CurrentTheme.ContextHelp.FOREGROUND }
        val link = ActionLink(message("signIn.createToken")) { BrowserUtil.browse(tokenPage) }
        return FormBuilder.createFormBuilder()
            .addComponent(hint)
            .addComponent(link)
            .addVerticalGap(8)
            .addLabeledComponent(message("signIn.token"), field)
            .panel
            .apply { border = JBUI.Borders.empty(4, 0) }
    }

    override fun getPreferredFocusedComponent(): JComponent = field

    override fun doValidate(): ValidationInfo? {
        val value = String(field.password).trim()
        if (value.isEmpty()) return ValidationInfo(message("signIn.empty"), field)
        if (!SteelReedApi.looksLikeToken(value)) return ValidationInfo(message("signIn.badFormat"), field)
        return null
    }

    override fun doOKAction() {
        val value = String(field.password).trim()
        var error: String? = null
        ProgressManager.getInstance().runProcessWithProgressSynchronously({
            try {
                SteelReedSession.get().signIn(value)
            } catch (e: ApiException) {
                error = when {
                    e.isUnauthenticated -> message("signIn.rejected")
                    e.code == "network" -> message("error.network", e.message ?: "")
                    else -> message("error.generic", e.message ?: e.code)
                }
            }
        }, message("signIn.checking"), true, null, contentPanel)
        if (error != null) {
            setErrorText(error, field)
            return
        }
        field.text = ""
        super.doOKAction()
    }
}
