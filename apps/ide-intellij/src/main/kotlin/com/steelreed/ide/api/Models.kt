package com.steelreed.ide.api

// JSON shapes of the SteelReed code API (/api/code/*). Fields are nullable or defaulted where the server may omit
// them, because Gson bypasses Kotlin constructors and leaves absent fields null.

data class SessionInfo(val name: String? = null, val pro: Boolean = false)

data class Progress(
    val solved: Boolean = false,
    val attempted: Boolean = false,
    val runs: Int = 0,
    val submits: Int = 0,
    val failedSubmits: Int = 0,
    val failedSubmitsToUnlock: Int = 0,
    val solutionUnlocked: Boolean = false,
)

data class ExerciseSummary(
    val slug: String = "",
    val title: String = "",
    val kind: String? = null,
    val difficulty: String? = null,
    val minutes: Int = 0,
    val topic: String? = null,
    val access: String = "free",
    val lab: String? = null,
    val solved: Boolean = false,
    val progress: Progress? = null,
) {
    val isPro: Boolean get() = access != "free"
}

data class Example(val input: String = "", val output: String = "")

data class ExerciseDetail(
    val slug: String = "",
    val title: String = "",
    val statement: String = "",
    val starter: String = "",
    val examples: List<Example>? = null,
    val hiddenTests: Int = 0,
    val timeLimitMs: Int = 0,
    val memoryMb: Int = 0,
    val solved: Boolean = false,
    val kind: String? = null,
    val difficulty: String? = null,
    val minutes: Int = 0,
    val topic: String? = null,
    val access: String = "free",
    val lab: String? = null,
    val aiClaim: String? = null,
    val hints: List<String>? = null,
    val progress: Progress? = null,
    val canRun: Boolean = false,
) {
    val isPro: Boolean get() = access != "free"

    /** A `pro_only` exercise opened without Pro: the server sends its name and numbers only, no text and no starter. */
    val isLocked: Boolean get() = access == "pro_only" && !canRun && starter.isEmpty()
}

data class Solution(val slug: String = "", val source: String = "")

enum class RunMode { RUN, SUBMIT }

data class RunRequest(val exercise: String, val mode: RunMode, val source: String)

data class Diagnostic(val line: Int = 0, val severity: String? = null, val message: String? = null)

data class GradedTest(
    val index: Int = 0,
    val hidden: Boolean = false,
    val verdict: String? = null,
    val timeMs: Long = 0,
    val memoryKb: Long = 0,
    val input: String? = null,
    val expected: String? = null,
    val stdout: String? = null,
    val stderr: String? = null,
)

data class GradedRun(
    val compiled: Boolean = false,
    val diagnostics: List<Diagnostic>? = null,
    val compileOutput: String? = null,
    val tests: List<GradedTest>? = null,
    val passed: Int = 0,
    val total: Int = 0,
    val accepted: Boolean = false,
)

data class RunResponse(
    val id: String = "",
    val exercise: String? = null,
    val mode: RunMode? = null,
    val status: String? = null,
    val queuePosition: Long = 0,
    val error: String? = null,
    val result: GradedRun? = null,
) {
    val isFinished: Boolean get() = status == "DONE" || status == "FAILED"
}
