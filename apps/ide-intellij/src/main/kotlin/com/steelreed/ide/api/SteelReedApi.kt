package com.steelreed.ide.api

import com.google.gson.Gson
import com.google.gson.JsonParser
import com.google.gson.reflect.TypeToken
import java.io.IOException
import java.net.URI
import java.net.URLEncoder
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.nio.charset.StandardCharsets
import java.time.Duration

/**
 * A refusal from the API (problem+json whose `error` field holds the reason), or a network failure ([status] 0,
 * code "network").
 * [retryAfterSeconds] comes from the Retry-After header of a 429.
 */
class ApiException(
    val status: Int,
    val code: String,
    message: String,
    val retryAfterSeconds: Long? = null,
    cause: Throwable? = null,
) : IOException(message, cause) {
    val isUnauthenticated: Boolean get() = status == 401 || code == "unauthenticated"
    val isProRequired: Boolean get() = code == "pro_required"
    val isRateLimited: Boolean get() = status == 429
}

/**
 * Blocking client for the SteelReed code API. Call it off the EDT (background tasks). The token travels only in the
 * Authorization header, never in a URL.
 */
class SteelReedApi(
    baseUrl: String,
    private val token: String,
    private val userAgent: String = "SteelReed-IntelliJ",
    private val http: HttpClient = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).followRedirects(HttpClient.Redirect.NEVER).build(),
) {
    private val base = baseUrl.trimEnd('/')
    private val gson = Gson()

    fun session(): SessionInfo = get("/api/code/session", SessionInfo::class.java)

    fun exercises(locale: String): List<ExerciseSummary> =
        get("/api/code/exercises?locale=${enc(locale)}", object : TypeToken<List<ExerciseSummary>>() {}.type)

    fun exercise(slug: String, locale: String): ExerciseDetail =
        get("/api/code/exercises/${enc(slug)}?locale=${enc(locale)}", ExerciseDetail::class.java)

    fun solution(slug: String): Solution = get("/api/code/exercises/${enc(slug)}/solution", Solution::class.java)

    fun startRun(exercise: String, mode: RunMode, source: String): RunResponse =
        send(request("/api/code/runs").POST(HttpRequest.BodyPublishers.ofString(gson.toJson(RunRequest(exercise, mode, source)))).header("Content-Type", "application/json").build(), RunResponse::class.java)

    fun run(id: String): RunResponse = get("/api/code/runs/${enc(id)}", RunResponse::class.java)

    /**
     * Queues a run and polls until it is DONE or FAILED. [onUpdate] sees every intermediate state (queue position);
     * [isCancelled] is checked between polls. Gives up with code "timeout" after [timeout].
     */
    fun runAndWait(
        exercise: String,
        mode: RunMode,
        source: String,
        onUpdate: (RunResponse) -> Unit = {},
        isCancelled: () -> Boolean = { false },
        pollEvery: Duration = Duration.ofSeconds(1),
        timeout: Duration = Duration.ofSeconds(60),
        sleep: (Long) -> Unit = { Thread.sleep(it) },
    ): RunResponse {
        var current = startRun(exercise, mode, source)
        onUpdate(current)
        val deadline = System.nanoTime() + timeout.toNanos()
        while (!current.isFinished) {
            if (isCancelled()) throw ApiException(0, "cancelled", "Cancelled")
            if (System.nanoTime() > deadline) throw ApiException(0, "timeout", "The run did not finish in ${timeout.seconds} s")
            sleep(pollEvery.toMillis())
            current = run(current.id)
            onUpdate(current)
        }
        return current
    }

    private fun <T> get(path: String, type: java.lang.reflect.Type): T = send(request(path).GET().build(), type)

    private fun request(path: String): HttpRequest.Builder =
        HttpRequest.newBuilder(URI.create(base + path))
            .timeout(Duration.ofSeconds(20))
            .header("Authorization", "Bearer $token")
            .header("Accept", "application/json")
            .header("User-Agent", userAgent)

    private fun <T> send(request: HttpRequest, type: java.lang.reflect.Type): T {
        val response = try {
            http.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8))
        } catch (e: InterruptedException) {
            Thread.currentThread().interrupt()
            throw ApiException(0, "cancelled", "Cancelled", cause = e)
        } catch (e: IOException) {
            throw ApiException(0, "network", e.message ?: "Network error", cause = e)
        }
        val status = response.statusCode()
        if (status !in 200..299) throw problem(status, response)
        return try {
            gson.fromJson<T>(response.body(), type) ?: throw ApiException(status, "bad_response", "Empty response")
        } catch (e: RuntimeException) {
            throw ApiException(status, "bad_response", "Unexpected response from the server", cause = e)
        }
    }

    private fun problem(status: Int, response: HttpResponse<String>): ApiException {
        var code = when (status) {
            401 -> "unauthenticated"
            403 -> "forbidden"
            404 -> "not_found"
            429 -> "rate_limited"
            in 300..399 -> "redirect"
            else -> "http_$status"
        }
        var detail = "HTTP $status"
        try {
            val json = JsonParser.parseString(response.body()).asJsonObject
            // The machine-readable reason is `error` (e.g. "pro_required"); `code` is read too, for older responses.
            (json.get("error") ?: json.get("code"))?.takeIf { it.isJsonPrimitive }?.asString?.let { code = it }
            (json.get("detail") ?: json.get("title"))?.takeIf { it.isJsonPrimitive }?.asString?.let { detail = it }
        } catch (_: RuntimeException) {
            // Not problem+json (proxy page, HTML error): keep the status-based code.
        }
        val retryAfter = response.headers().firstValue("Retry-After").map { it.trim().toLongOrNull() }.orElse(null)
        return ApiException(status, code, detail, retryAfter)
    }

    private fun enc(value: String) = URLEncoder.encode(value, StandardCharsets.UTF_8)

    companion object {
        /** Tokens are created on /me/ide/ as `sr_` + random characters; anything else is a paste mistake. */
        fun looksLikeToken(value: String): Boolean = Regex("^sr_[A-Za-z0-9_-]{20,}$").matches(value.trim())

        /** Tokens may only travel over HTTPS, except to a developer's own machine. */
        fun isAllowedBaseUrl(value: String): Boolean {
            val uri = try {
                URI.create(value.trim())
            } catch (_: IllegalArgumentException) {
                return false
            }
            val host = uri.host ?: return false
            return when (uri.scheme) {
                "https" -> true
                "http" -> host == "localhost" || host == "127.0.0.1" || host == "[::1]" || host.endsWith(".localhost")
                else -> false
            }
        }
    }
}
