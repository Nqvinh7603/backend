package com.steelreed.ide

/**
 * One-click Vietnamese/English switch in the tool window toolbar (owner, 03/12/2026: "easy Vietnamese/English").
 * The button shows the language in use; a click switches to the other one and stores it as the explicit setting,
 * so "auto" (follow the JVM locale) becomes "vi" or "en" after the first click. No platform classes: unit-tested.
 */
object LanguageToggle {
    /** Label of the toolbar button: the language currently in use. */
    fun label(current: String): String = if (current == "vi") "VI" else "EN"

    /** The language a click switches to: always an explicit "vi" or "en", never "auto". */
    fun next(current: String): String = if (current == "vi") "en" else "vi"

    /**
     * Applies a click: [preference] is the saved setting ("auto", "vi", "en"), [effective] the language in use.
     * @return the new explicit setting, which is also the new language in use.
     */
    fun toggle(preference: String, effective: String): String {
        val current = if (preference == "vi" || preference == "en") preference else effective
        return next(current)
    }
}
