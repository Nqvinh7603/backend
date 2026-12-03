package com.steelreed.ide.local

import com.steelreed.ide.api.Diagnostic
import com.steelreed.ide.api.Example
import com.steelreed.ide.api.GradedRun
import com.steelreed.ide.api.GradedTest
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream
import java.nio.charset.StandardCharsets
import java.nio.file.Files
import java.nio.file.Path
import java.util.Comparator
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

/**
 * "Run examples" on the member's own JDK (owner, 02/12/2026: run locally, submit on the server). Mirrors the server
 * sandbox (apps/sandbox Worker + api Grader): same javac flags, same JVM flags, same verdicts, same output
 * normalisation. Only the public examples run here; hidden tests and the "solved" grading stay on the server.
 * Plain Java process APIs, no IntelliJ classes, so it is unit-tested with a real JDK.
 */
object LocalRunner {
    const val STDOUT_CAP = 64 * 1024
    const val STDERR_CAP = 2 * 1024
    const val COMPILE_OUTPUT_CAP = 8 * 1024
    const val COMPILE_TIMEOUT_MS = 30_000L
    private const val SHOWN_OUTPUT = 4 * 1024

    private val DIAGNOSTIC = Regex("""^(?:.*[/\\])?Main\.java:(\d+): (error|warning): (.*)$""", RegexOption.MULTILINE)

    /** Same rule as the server Grader: CRLF/CR → LF, trailing spaces of each line and trailing blank lines do not count. */
    fun normalize(output: String?): String {
        if (output == null) return ""
        val lines = output.replace("\r\n", "\n").replace('\r', '\n').split("\n")
        return lines.joinToString("\n") { it.trimEnd() }.trimEnd('\n')
    }

    /** javac errors and warnings, at most 30 (as the server). */
    fun diagnostics(compileOutput: String): List<Diagnostic> =
        DIAGNOSTIC.findAll(compileOutput).take(30).map {
            Diagnostic(it.groupValues[1].toInt(), it.groupValues[2], it.groupValues[3].trim())
        }.toList()

    /** Time budget of one example: three times the server limit (a laptop JVM starts cold), at least 2 s. */
    fun timeLimitMs(serverLimitMs: Int): Long = maxOf(serverLimitMs.toLong() * 3, 2_000L)

    fun run(jdk: Jdk, source: String, examples: List<Example>, timeLimitMs: Int, memoryMb: Int, isCancelled: () -> Boolean = { false }): GradedRun {
        val dir = Files.createTempDirectory("steelreed-run-")
        try {
            val src = dir.resolve("Main.java")
            Files.writeString(src, source, StandardCharsets.UTF_8)
            val out = Files.createDirectories(dir.resolve("classes"))
            val compile = exec(
                listOf(jdk.javac.toString(), "-encoding", "UTF-8", "-proc:none", "-implicit:none", "-Xmaxerrs", "30", "-Xdiags:compact", "-g:none", "-d", out.toString(), "Main.java"),
                // Not cancellable (bounded by its 30 s timeout): a cancel mid-compile must not read as a compile error.
                dir, stdin = null, timeoutMs = COMPILE_TIMEOUT_MS, stdoutCap = COMPILE_OUTPUT_CAP, stderrCap = COMPILE_OUTPUT_CAP, isCancelled = { false },
            )
            val compileOutput = (compile.stdout + compile.stderr).take(COMPILE_OUTPUT_CAP).replace(src.toString(), "Main.java")
            val diagnostics = diagnostics(compileOutput)
            if (compile.timedOut || compile.exitCode != 0) {
                return GradedRun(compiled = false, diagnostics = diagnostics, compileOutput = compileOutput, tests = emptyList(), passed = 0, total = examples.size, accepted = false)
            }
            val budget = timeLimitMs(timeLimitMs)
            val memory = if (memoryMb > 0) memoryMb else 256
            var stopped = false
            val tests = examples.mapIndexed { index, example ->
                if (stopped || isCancelled()) {
                    stopped = true
                    return@mapIndexed GradedTest(index = index, verdict = "NOT_RUN", input = example.input, expected = example.output)
                }
                val r = exec(
                    listOf(jdk.java.toString(), "-Xmx${memory}m", "-Xms8m", "-Xss4m", "-XX:+UseSerialGC", "-cp", out.toString(), "Main"),
                    dir, stdin = example.input, timeoutMs = budget, stdoutCap = STDOUT_CAP, stderrCap = STDERR_CAP, isCancelled = isCancelled,
                )
                val verdict = when {
                    r.timedOut -> "TIME_LIMIT"
                    r.stdoutTruncated -> "OUTPUT_LIMIT"
                    r.stderr.contains("java.lang.OutOfMemoryError") -> "MEMORY_LIMIT"
                    r.exitCode != 0 -> "RUNTIME_ERROR"
                    normalize(r.stdout) == normalize(example.output) -> "PASSED"
                    else -> "WRONG_ANSWER"
                }
                GradedTest(index = index, hidden = false, verdict = verdict, timeMs = r.elapsedMs, memoryKb = 0, input = example.input,
                    expected = example.output, stdout = r.stdout.take(SHOWN_OUTPUT), stderr = r.stderr.take(STDERR_CAP))
            }
            return GradedRun(compiled = true, diagnostics = diagnostics, compileOutput = null, tests = tests, passed = tests.count { it.verdict == "PASSED" }, total = tests.size, accepted = false)
        } finally {
            deleteQuietly(dir)
        }
    }

    class Exec(val exitCode: Int, val stdout: String, val stderr: String, val stdoutTruncated: Boolean, val timedOut: Boolean, val elapsedMs: Long)

    private fun exec(command: List<String>, dir: Path, stdin: String?, timeoutMs: Long, stdoutCap: Int, stderrCap: Int, isCancelled: () -> Boolean): Exec {
        val started = System.nanoTime()
        val process = ProcessBuilder(command).directory(dir.toFile()).start()
        val stdout = Capture(process.inputStream, stdoutCap)
        val stderr = Capture(process.errorStream, stderrCap)
        thread(isDaemon = true, name = "steelreed-stdin") {
            try {
                process.outputStream.use { if (stdin != null) it.write(stdin.toByteArray(StandardCharsets.UTF_8)) }
            } catch (_: IOException) {
                // The program exited (or closed stdin) before reading all input: same as on the server.
            }
        }
        var timedOut = false
        val deadline = started + TimeUnit.MILLISECONDS.toNanos(timeoutMs)
        while (!process.waitFor(20, TimeUnit.MILLISECONDS)) {
            if (stdout.overflowed) break
            if (System.nanoTime() > deadline) {
                timedOut = true
                break
            }
            if (isCancelled()) break
        }
        if (process.isAlive) {
            process.descendants().forEach { it.destroyForcibly() }
            process.destroyForcibly()
            process.waitFor(5, TimeUnit.SECONDS)
        }
        val elapsed = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - started)
        stdout.join()
        stderr.join()
        val exit = if (process.isAlive) -1 else process.exitValue()
        return Exec(exit, stdout.text(), stderr.text(), stdout.overflowed, timedOut, elapsed)
    }

    /** Reads a stream on its own thread, keeps at most `cap` bytes and notes when more arrived. */
    private class Capture(stream: InputStream, private val cap: Int) {
        private val buffer = ByteArrayOutputStream()

        @Volatile
        var overflowed = false

        private val reader = thread(isDaemon = true, name = "steelreed-capture") {
            val chunk = ByteArray(8 * 1024)
            try {
                stream.use {
                    while (true) {
                        val n = it.read(chunk)
                        if (n < 0) break
                        synchronized(buffer) {
                            val room = cap - buffer.size()
                            if (room > 0) buffer.write(chunk, 0, minOf(n, room))
                            if (n > room) overflowed = true
                        }
                    }
                }
            } catch (_: IOException) {
                // Stream closed when the process was killed.
            }
        }

        fun join() = reader.join(2_000)

        fun text(): String = synchronized(buffer) { buffer.toString(StandardCharsets.UTF_8) }
    }

    private fun deleteQuietly(dir: Path) {
        try {
            Files.walk(dir).use { paths -> paths.sorted(Comparator.reverseOrder()).forEach { Files.deleteIfExists(it) } }
        } catch (_: IOException) {
            // A temp dir left behind is cleaned by the OS; never fail a run because of it.
        }
    }
}
