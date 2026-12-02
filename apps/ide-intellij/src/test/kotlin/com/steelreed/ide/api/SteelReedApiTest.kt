package com.steelreed.ide.api

import com.sun.net.httpserver.HttpExchange
import com.sun.net.httpserver.HttpServer
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import java.net.InetSocketAddress
import java.nio.charset.StandardCharsets
import java.time.Duration
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.atomic.AtomicInteger

class SteelReedApiTest {
    private lateinit var server: HttpServer
    private val requests = CopyOnWriteArrayList<Recorded>()
    private val handlers = mutableMapOf<String, (HttpExchange) -> Pair<Int, String>>()
    private val token = "sr_" + "a".repeat(43)

    data class Recorded(val method: String, val path: String, val auth: String?, val accept: String?, val body: String)

    @BeforeEach
    fun start() {
        server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        server.createContext("/") { exchange ->
            val body = exchange.requestBody.readAllBytes().toString(StandardCharsets.UTF_8)
            requests += Recorded(exchange.requestMethod, exchange.requestURI.toString(), exchange.requestHeaders.getFirst("Authorization"), exchange.requestHeaders.getFirst("Accept"), body)
            val key = "${exchange.requestMethod} ${exchange.requestURI.path}"
            val (status, response) = handlers[key]?.invoke(exchange) ?: (404 to """{"status":404,"error":"not_found","detail":"No such route"}""")
            val bytes = response.toByteArray(StandardCharsets.UTF_8)
            exchange.responseHeaders.add("Content-Type", if (status >= 400) "application/problem+json" else "application/json")
            exchange.sendResponseHeaders(status, bytes.size.toLong())
            exchange.responseBody.use { it.write(bytes) }
        }
        server.start()
    }

    @AfterEach
    fun stop() = server.stop(0)

    private fun api() = SteelReedApi("http://127.0.0.1:${server.address.port}/", token)

    @Test
    fun `given a valid token when asking the session then name and tier come back and the token is sent as a bearer header`() {
        handlers["GET /api/code/session"] = { 200 to """{"name":"Vinh","pro":true}""" }

        val session = api().session()

        assertEquals(SessionInfo("Vinh", true), session)
        val request = requests.single()
        assertEquals("Bearer $token", request.auth)
        assertEquals("application/json", request.accept)
        assertFalse(request.path.contains(token), "the token must never be in the URL")
    }

    @Test
    fun `given a revoked token when calling the api then an unauthenticated error is raised from the error field`() {
        handlers["GET /api/code/session"] = { 401 to """{"status":401,"error":"unauthenticated","detail":"Token expired"}""" }

        val e = assertThrows<ApiException> { api().session() }

        assertEquals(401, e.status)
        assertEquals("unauthenticated", e.code)
        assertTrue(e.isUnauthenticated)
        assertEquals("Token expired", e.message)
    }

    @Test
    fun `given a member without pro when running a pro exercise then pro_required is reported`() {
        handlers["POST /api/code/runs"] = { 403 to """{"status":403,"error":"pro_required","detail":"Pro only"}""" }

        val e = assertThrows<ApiException> { api().startRun("p95", RunMode.RUN, "class Main{}") }

        assertTrue(e.isProRequired)
    }

    @Test
    fun `given too many runs when submitting then the retry-after seconds are kept`() {
        handlers["POST /api/code/runs"] = { exchange ->
            exchange.responseHeaders.add("Retry-After", "17")
            429 to """{"status":429,"error":"queue_full","detail":"Too many runs are waiting"}"""
        }

        val e = assertThrows<ApiException> { api().startRun("x", RunMode.SUBMIT, "") }

        assertTrue(e.isRateLimited)
        assertEquals("queue_full", e.code)
        assertEquals(17L, e.retryAfterSeconds)
    }

    @Test
    fun `given a non-json error page when the server fails then the status decides the code`() {
        handlers["GET /api/code/exercises"] = { 502 to "<html>Bad gateway</html>" }

        val e = assertThrows<ApiException> { api().exercises("vi") }

        assertEquals("http_502", e.code)
    }

    @Test
    fun `given no server when calling then a network error is raised`() {
        val dead = SteelReedApi("http://127.0.0.1:1", token)

        val e = assertThrows<ApiException> { dead.session() }

        assertEquals("network", e.code)
    }

    @Test
    fun `when listing exercises then the locale is passed and missing fields get defaults`() {
        handlers["GET /api/code/exercises"] = {
            200 to """[{"slug":"two-sum","title":"Two sum","access":"pro","difficulty":"easy","minutes":10,"topic":"collections","solved":true},{"slug":"b","title":"B"}]"""
        }

        val list = api().exercises("en")

        assertEquals("/api/code/exercises?locale=en", requests.single().path)
        assertEquals(2, list.size)
        assertTrue(list[0].isPro)
        assertTrue(list[0].solved)
        assertEquals("free", list[1].access)
        assertNull(list[1].topic)
    }

    @Test
    fun `when reading one exercise then statement starter and examples are parsed`() {
        handlers["GET /api/code/exercises/two-sum"] = {
            200 to """{"slug":"two-sum","title":"Two sum","statement":"Read **n**","starter":"public class Main {}","examples":[{"input":"1 2","output":"3"}],"hiddenTests":5,"timeLimitMs":2000,"memoryMb":256,"canRun":true,"hints":["Use a map"]}"""
        }

        val detail = api().exercise("two-sum", "vi")

        assertEquals("public class Main {}", detail.starter)
        assertEquals(listOf(Example("1 2", "3")), detail.examples)
        assertEquals(5, detail.hiddenTests)
        assertTrue(detail.canRun)
        assertEquals("/api/code/exercises/two-sum?locale=vi", requests.single().path)
    }

    @Test
    fun `when running then the request body carries exercise mode and source, and polling stops at DONE`() {
        val polls = AtomicInteger()
        handlers["POST /api/code/runs"] = { 202 to """{"id":"r1","exercise":"two-sum","mode":"RUN","status":"QUEUED","queuePosition":2}""" }
        handlers["GET /api/code/runs/r1"] = {
            if (polls.incrementAndGet() < 3) {
                200 to """{"id":"r1","mode":"RUN","status":"RUNNING","queuePosition":0}"""
            } else {
                200 to """{"id":"r1","mode":"RUN","status":"DONE","result":{"compiled":true,"diagnostics":[],"tests":[{"index":0,"hidden":false,"verdict":"PASSED","timeMs":12,"memoryKb":20480}],"passed":1,"total":1,"accepted":false}}"""
            }
        }
        val seen = mutableListOf<String?>()

        val done = api().runAndWait("two-sum", RunMode.RUN, "class Main { /* ứng dụng */ }", onUpdate = { seen += it.status }, sleep = {})

        assertEquals("DONE", done.status)
        assertEquals(1, done.result!!.passed)
        assertEquals(listOf("QUEUED", "RUNNING", "RUNNING", "DONE"), seen)
        val post = requests.first()
        assertEquals("POST", post.method)
        assertTrue(post.body.contains("\"exercise\":\"two-sum\""))
        assertTrue(post.body.contains("\"mode\":\"RUN\""))
        assertTrue(post.body.contains("ứng dụng"), "the source is sent as UTF-8")
    }

    @Test
    fun `when the run never finishes then it times out instead of polling forever`() {
        handlers["POST /api/code/runs"] = { 202 to """{"id":"r2","status":"QUEUED"}""" }
        handlers["GET /api/code/runs/r2"] = { 200 to """{"id":"r2","status":"RUNNING"}""" }

        val e = assertThrows<ApiException> {
            api().runAndWait("x", RunMode.SUBMIT, "", pollEvery = Duration.ofMillis(5), timeout = Duration.ofMillis(60), sleep = { Thread.sleep(it) })
        }

        assertEquals("timeout", e.code)
    }

    @Test
    fun `when cancelled between polls then it stops with cancelled`() {
        handlers["POST /api/code/runs"] = { 202 to """{"id":"r3","status":"QUEUED"}""" }

        val e = assertThrows<ApiException> { api().runAndWait("x", RunMode.RUN, "", isCancelled = { true }, sleep = {}) }

        assertEquals("cancelled", e.code)
    }

    @Test
    fun `when the solution is locked then solution_locked is reported`() {
        handlers["GET /api/code/exercises/x/solution"] = { 403 to """{"status":403,"error":"solution_locked","detail":"Locked"}""" }

        val e = assertThrows<ApiException> { api().solution("x") }

        assertEquals("solution_locked", e.code)
    }

    @Test
    fun `token format and base url rules`() {
        assertTrue(SteelReedApi.looksLikeToken("sr_" + "A1b2_-".repeat(7) + "x"))
        assertFalse(SteelReedApi.looksLikeToken("ghp_abcdefghijklmnopqrstuvwxyz"))
        assertFalse(SteelReedApi.looksLikeToken("sr_short"))
        assertTrue(SteelReedApi.isAllowedBaseUrl("https://steelreed.com"))
        assertTrue(SteelReedApi.isAllowedBaseUrl("http://localhost:8080"))
        assertFalse(SteelReedApi.isAllowedBaseUrl("http://steelreed.com"), "tokens never travel over plain http to a remote host")
        assertFalse(SteelReedApi.isAllowedBaseUrl("ftp://steelreed.com"))
        assertFalse(SteelReedApi.isAllowedBaseUrl("not a url"))
    }
}
