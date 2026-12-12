package com.vinhnq.api.duel;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.shared.security.SessionAuthentication;
import com.vinhnq.api.user.domain.AppUser;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.function.Predicate;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.MediaType;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.session.Session;
import org.springframework.session.SessionRepository;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Real port, real WebSocket clients with real SESSION cookies, a topic of 6 FREE + 6 PRO quiz questions per test. */
abstract class DuelSocketSupport extends IntegrationTestSupport {

	static final String ORIGIN = "http://localhost:3000";

	@LocalServerPort
	int port;

	@Autowired
	@SuppressWarnings("rawtypes")
	SessionRepository sessions;

	@Autowired
	JsonMapper json;

	protected String topic;

	final List<Client> clients = new ArrayList<>();

	@BeforeEach
	void seed() {
		setFlag("quiz_duel", "MEMBER");
		topic = "duel-" + UUID.randomUUID().toString().substring(0, 8);
		for (int i = 0; i < 6; i++) {
			question(topic, "free" + i, "free", i % 4);
			question(topic, "pro" + i, "pro", i % 4);
		}
	}

	@AfterEach
	void closeClients() {
		clients.forEach(Client::close);
	}

	// --- helpers --------------------------------------------------------------------------------------------

	protected String createRoom(AppUser host) throws Exception {
		String body = mvc.perform(post("/api/duels").with(signedInAs(host)).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"topic\":\"" + topic + "\"}"))
			.andExpect(status().isCreated())
			.andReturn().getResponse().getContentAsString();
		return json.readTree(body).path("code").asString();
	}

	protected void join(AppUser user, String code) throws Exception {
		mvc.perform(post("/api/duels/" + code + "/join").with(signedInAs(user)).with(xsrf()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.you").value(1));
	}

	protected void question(String topic, String name, String access, int answer) {
		String slug = topic + "-" + name;
		jdbc.update("""
				insert into content_item (content_type, slug, title_vi, title_en, group_key, group_label, sort_date,
				    sort_title, fm_access, level, quiz_answer)
				values ('question', ?, ?, ?, ?, ?, 'epoch', ?, ?, 'junior', ?)""", slug, "Câu " + name,
				"Question " + name, topic, topic, slug, access, answer);
	}

	/** A SESSION cookie as a real login leaves it (security context stored in the JDBC session). */
	@SuppressWarnings("unchecked")
	protected String cookie(AppUser user) {
		Session session = sessions.createSession();
		session.setAttribute("SPRING_SECURITY_CONTEXT",
				new SecurityContextImpl(SessionAuthentication.of(user.id(), "MEMBER")));
		sessions.save(session);
		return "SESSION=" + Base64.getEncoder().encodeToString(session.getId().getBytes(StandardCharsets.UTF_8));
	}

	protected Client connect(AppUser user, String code) throws Exception {
		return connectAs(cookie(user), code, ORIGIN);
	}

	protected Client connectAs(String cookie, String code, String origin) throws Exception {
		WebSocketHttpHeaders headers = new WebSocketHttpHeaders();
		if (cookie != null) {
			headers.add("Cookie", cookie);
		}
		headers.setOrigin(origin);
		Client client = new Client();
		WebSocketSession session = new StandardWebSocketClient()
			.execute(client, headers, URI.create("ws://localhost:" + port + "/api/ws/duel?code=" + code))
			.get(5, TimeUnit.SECONDS);
		client.session = session;
		clients.add(client);
		return client;
	}

	final class Client extends TextWebSocketHandler {

		final BlockingQueue<JsonNode> messages = new LinkedBlockingQueue<>();

		volatile WebSocketSession session;

		@Override
		protected void handleTextMessage(WebSocketSession s, TextMessage message) {
			messages.add(json.readTree(message.getPayload()));
		}

		void answer(int q, int option) throws Exception {
			session.sendMessage(new TextMessage("{\"t\":\"answer\",\"q\":" + q + ",\"o\":" + option + "}"));
		}

		JsonNode awaitState(Predicate<JsonNode> room) throws InterruptedException {
			return await(m -> m.path("t").asString().equals("state") && room.test(m.path("room"))).path("room");
		}

		String awaitAck(int q) throws InterruptedException {
			return await(m -> m.path("t").asString().equals("ack") && m.path("q").asInt() == q).path("result")
				.asString();
		}

		JsonNode await(Predicate<JsonNode> match) throws InterruptedException {
			long deadline = System.nanoTime() + Duration.ofSeconds(10).toNanos();
			while (System.nanoTime() < deadline) {
				JsonNode m = messages.poll(100, TimeUnit.MILLISECONDS);
				if (m != null && match.test(m)) {
					return m;
				}
			}
			throw new AssertionError("no matching message within 10 s");
		}

		void close() {
			try {
				if (session != null && session.isOpen()) {
					session.close(CloseStatus.NORMAL);
				}
			}
			catch (Exception e) {
				// already closed
			}
		}

	}

}
