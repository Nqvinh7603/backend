package com.steelreed.ide.settings

import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.components.PersistentStateComponent
import com.intellij.openapi.components.Service
import com.intellij.openapi.components.State
import com.intellij.openapi.components.Storage
import com.steelreed.ide.SteelReedBundle
import com.steelreed.ide.Workspace
import java.nio.file.Path

/** Non-secret settings (the token is in PasswordSafe, see SteelReedSession). */
@Service(Service.Level.APP)
@State(name = "SteelReedSettings", storages = [Storage("steelreed.xml")])
class SteelReedSettings : PersistentStateComponent<SteelReedSettings.State> {
    class State {
        var baseUrl: String = DEFAULT_BASE_URL
        var workspaceDir: String = ""
        /** "auto", "vi" or "en": language of the plugin UI and of the exercises. */
        var language: String = "auto"
    }

    private var state = State()

    override fun getState(): State = state

    override fun loadState(loaded: State) {
        state = loaded
        SteelReedBundle.use(loaded.language)
    }

    val baseUrl: String get() = state.baseUrl.trim().trimEnd('/').ifEmpty { DEFAULT_BASE_URL }

    val workspace: Path get() = Workspace.resolveDir(state.workspaceDir)

    /** Locale sent to the API for titles and statements. */
    val contentLocale: String get() = SteelReedBundle.language

    companion object {
        const val DEFAULT_BASE_URL = "https://steelreed.com"

        fun get(): SteelReedSettings = ApplicationManager.getApplication().getService(SteelReedSettings::class.java)
    }
}
