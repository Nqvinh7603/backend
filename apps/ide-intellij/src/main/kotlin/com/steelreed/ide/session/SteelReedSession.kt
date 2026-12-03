package com.steelreed.ide.session

import com.intellij.credentialStore.CredentialAttributes
import com.intellij.credentialStore.Credentials
import com.intellij.credentialStore.generateServiceName
import com.intellij.ide.passwordSafe.PasswordSafe
import com.intellij.openapi.application.ApplicationInfo
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.components.Service
import com.intellij.util.messages.Topic
import com.steelreed.ide.api.SessionInfo
import com.steelreed.ide.api.SteelReedApi
import com.steelreed.ide.settings.SteelReedSettings

/**
 * Who is signed in. The personal token is stored only in the IDE's password store (PasswordSafe: OS keychain or the
 * KeePass file), keyed by server address; this class keeps the last /api/code/session answer in memory.
 */
@Service(Service.Level.APP)
class SteelReedSession {
    fun interface Listener {
        fun changed()
    }

    @Volatile
    var info: SessionInfo? = null
        private set

    private fun attributes(baseUrl: String): CredentialAttributes = CredentialKeys.forService(generateServiceName("SteelReed", baseUrl))

    /** Reads the password store: call from a background thread (it may block on the OS keychain). */
    fun token(): String? = PasswordSafe.instance.getPassword(attributes(SteelReedSettings.get().baseUrl))?.takeIf { it.isNotBlank() }

    fun hasToken(): Boolean = token() != null

    /** API client for the signed-in member, or null when there is no token. Background thread only. */
    fun api(): SteelReedApi? = token()?.let { api(it) }

    fun api(token: String): SteelReedApi {
        val app = ApplicationInfo.getInstance()
        return SteelReedApi(SteelReedSettings.get().baseUrl, token, "SteelReed-IntelliJ (${app.versionName} ${app.fullVersion})")
    }

    /** Checks the token with the server, then stores it. Throws ApiException when it is refused. Background thread. */
    fun signIn(token: String): SessionInfo {
        val clean = token.trim()
        val session = api(clean).session()
        PasswordSafe.instance.set(attributes(SteelReedSettings.get().baseUrl), Credentials("token", clean))
        info = session
        notifyChanged()
        return session
    }

    /** Refreshes [info] from the server (after a purchase of Pro, for example). Background thread. */
    fun refresh(): SessionInfo? {
        val api = api() ?: run { info = null; return null }
        info = api.session()
        return info
    }

    fun signOut() {
        val baseUrl = SteelReedSettings.get().baseUrl
        info = null
        ApplicationManager.getApplication().executeOnPooledThread {
            PasswordSafe.instance.set(attributes(baseUrl), null)
            notifyChanged()
        }
    }

    /** The token was refused by the server (expired or revoked): forget it. */
    fun forgetRejectedToken() = signOut()

    fun notifyChanged() {
        ApplicationManager.getApplication().invokeLater {
            ApplicationManager.getApplication().messageBus.syncPublisher(TOPIC).changed()
        }
    }

    companion object {
        val TOPIC: Topic<Listener> = Topic.create("SteelReed session", Listener::class.java)

        fun get(): SteelReedSession = ApplicationManager.getApplication().getService(SteelReedSession::class.java)
    }
}
