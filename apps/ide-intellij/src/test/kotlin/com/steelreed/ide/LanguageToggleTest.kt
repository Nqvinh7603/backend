package com.steelreed.ide

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test

class LanguageToggleTest {
    @Test
    fun `label shows the language in use`() {
        assertEquals("VI", LanguageToggle.label("vi"))
        assertEquals("EN", LanguageToggle.label("en"))
        assertEquals("EN", LanguageToggle.label("anything"))
    }

    @Test
    fun `a click switches between vi and en`() {
        assertEquals("en", LanguageToggle.toggle("vi", "vi"))
        assertEquals("vi", LanguageToggle.toggle("en", "en"))
    }

    @Test
    fun `from auto the first click becomes the explicit opposite of the language in use`() {
        assertEquals("en", LanguageToggle.toggle("auto", "vi"))
        assertEquals("vi", LanguageToggle.toggle("auto", "en"))
        assertEquals("vi", LanguageToggle.toggle("", "en"))
    }

    @Test
    fun `two clicks come back, and the bundle follows the new setting`() {
        val first = LanguageToggle.toggle("auto", "en")
        val second = LanguageToggle.toggle(first, first)
        assertEquals("vi", first)
        assertEquals("en", second)
        SteelReedBundle.use(first)
        assertEquals("vi", SteelReedBundle.language)
        SteelReedBundle.use(second)
        assertEquals("en", SteelReedBundle.language)
        SteelReedBundle.use("auto")
    }
}
