package com.steelreed.ide

import java.text.MessageFormat
import java.util.Locale
import java.util.MissingResourceException
import java.util.ResourceBundle

/**
 * UI strings in Vietnamese and English. IntelliJ has no Vietnamese language pack, so the platform's DynamicBundle
 * would always fall back to English; the language is resolved here instead (settings: auto / vi / en, where auto
 * follows the JVM locale). No platform classes, so it is usable from plain unit tests.
 */
object SteelReedBundle {
    private const val NAME = "messages.SteelReedBundle"

    @Volatile
    var language: String = autoLanguage()
        private set

    fun autoLanguage(): String = if (Locale.getDefault().language == "vi") "vi" else "en"

    /** @param preference "auto", "vi" or "en" (anything else counts as auto). */
    fun use(preference: String) {
        language = when (preference) {
            "vi", "en" -> preference
            else -> autoLanguage()
        }
    }

    fun message(key: String, vararg params: Any): String = format(language, key, *params)

    fun format(lang: String, key: String, vararg params: Any): String {
        val bundle = ResourceBundle.getBundle(NAME, Locale.forLanguageTag(lang), SteelReedBundle::class.java.classLoader, ResourceBundle.Control.getNoFallbackControl(ResourceBundle.Control.FORMAT_PROPERTIES))
        val pattern = try {
            bundle.getString(key)
        } catch (_: MissingResourceException) {
            return key
        }
        return if (params.isEmpty()) pattern else MessageFormat(pattern, Locale.forLanguageTag(lang)).format(params)
    }
}
