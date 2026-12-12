package com.vinhnq.api.duel.web;

import com.vinhnq.api.duel.application.DuelFanout;
import com.vinhnq.api.duel.application.DuelService;
import com.vinhnq.api.duel.domain.DuelException;
import com.vinhnq.api.duel.domain.DuelRoom;
import com.vinhnq.api.duel.domain.DuelRules.AnswerResult;
import com.vinhnq.api.duel.domain.DuelView;
import java.io.IOException;
import java.time.Clock;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.SmartLifecycle;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.ConcurrentWebSocketSessionDecorator;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The duel socket ({@code /api/ws/duel?code=…}), one per player and tab. Browser → server: {@code answer} (question,
 * shown option) and {@code ping}. Server → browser: {@code state} (the room as this player may see it, after every
 * change), {@code ack} (what happened to an answer), {@code pong}, {@code error}.
 * <p>
 * This instance ticks every room it holds a socket of (every 250 ms; compare-and-set makes a double tick harmless) and
 * refreshes the players' connection keys every second, which is how the other instance (and the forfeit rule) knows
 * a player is still here.
 */
@Component
@Slf4j
class DuelSocketHandler extends TextWebSocketHandler implements SmartLifecycle {

	static final String CODE = "duel.code";

	static final String USER = "duel.user";

	/** Close codes the client acts on: room gone / not a player. */
	static final CloseStatus GONE = new CloseStatus(4404, "room gone");

	private static final long TICK_MS = 250;

	private record Conn(WebSocketSession out, long userId, String code) {
	}

	private final DuelService duels;

	private final JsonMapper json;

	private final Clock clock;

	private final Map<String, Map<String, Conn>> rooms = new ConcurrentHashMap<>();

	private final AtomicLong ticks = new AtomicLong();

	private volatile ScheduledExecutorService ticker;

	DuelSocketHandler(DuelService duels, DuelFanout fanout, JsonMapper json, Clock clock) {
		this.duels = duels;
		this.json = json;
		this.clock = clock;
		fanout.subscribe(this::push);
	}

	@Override
	public void afterConnectionEstablished(WebSocketSession session) {
		String code = (String) session.getAttributes().get(CODE);
		long userId = (Long) session.getAttributes().get(USER);
		session.setTextMessageSizeLimit(4 * 1024); // an answer is a few bytes
		Conn conn = new Conn(new ConcurrentWebSocketSessionDecorator(session, 5_000, 64 * 1024), userId, code);
		rooms.computeIfAbsent(code, k -> new ConcurrentHashMap<>()).put(session.getId(), conn);
		try {
			duels.touch(code, userId);
			duels.room(code).ifPresentOrElse(room -> send(conn, state(room, userId)), () -> close(conn, GONE));
		}
		catch (DuelException e) {
			send(conn, error(e.code()));
		}
	}

	@Override
	protected void handleTextMessage(WebSocketSession session, TextMessage message) {
		Conn conn = conn(session);
		if (conn == null) {
			return;
		}
		if (!duels.allowMessage(session.getId())) {
			send(conn, error("rate_limited"));
			return;
		}
		JsonNode body;
		try {
			body = json.readTree(message.getPayload());
		}
		catch (RuntimeException e) {
			send(conn, error("bad_message"));
			return;
		}
		String type = body.path("t").asString("");
		try {
			switch (type) {
				case "answer" -> {
					if (!body.path("q").isInt() || !body.path("o").isInt()) {
						send(conn, error("bad_message"));
						return;
					}
					int q = body.path("q").asInt();
					AnswerResult result = duels.answer(conn.code(), conn.userId(), q, body.path("o").asInt());
					Map<String, Object> ack = new LinkedHashMap<>();
					ack.put("t", "ack");
					ack.put("q", q);
					ack.put("result", result.name());
					send(conn, ack);
				}
				case "ping" -> {
					duels.touch(conn.code(), conn.userId());
					send(conn, Map.of("t", "pong", "now", clock.millis()));
				}
				default -> send(conn, error("bad_message"));
			}
		}
		catch (DuelException e) {
			send(conn, error(e.code()));
			if (DuelException.NOT_FOUND.equals(e.code())) {
				close(conn, GONE);
			}
		}
	}

	@Override
	public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
		String code = (String) session.getAttributes().get(CODE);
		Long userId = (Long) session.getAttributes().get(USER);
		Map<String, Conn> conns = rooms.get(code);
		if (conns == null || userId == null) {
			return;
		}
		conns.remove(session.getId());
		boolean stillHere = conns.values().stream().anyMatch(c -> c.userId() == userId);
		if (conns.isEmpty()) {
			rooms.remove(code, conns);
		}
		if (!stillHere) {
			try {
				duels.leave(code, userId); // the next tick (here or elsewhere) starts the reconnect grace
			}
			catch (DuelException e) {
				log.debug("Duel leave {} skipped: {}", code, e.code());
			}
		}
	}

	@Override
	public void handleTransportError(WebSocketSession session, Throwable exception) {
		log.debug("Duel socket error: {}", exception.toString());
	}

	/** Fan-out: room {@code code} changed somewhere; push its new state to the sockets held here. */
	void push(String code) {
		Map<String, Conn> conns = rooms.get(code);
		if (conns == null || conns.isEmpty()) {
			return;
		}
		Optional<DuelRoom> room;
		try {
			room = duels.room(code);
		}
		catch (DuelException e) {
			conns.values().forEach(c -> send(c, error(e.code())));
			return;
		}
		if (room.isEmpty()) {
			conns.values().forEach(c -> close(c, GONE));
			return;
		}
		Map<Long, Map<String, Object>> byUser = new ConcurrentHashMap<>();
		for (Conn c : conns.values()) {
			send(c, byUser.computeIfAbsent(c.userId(), id -> state(room.get(), id)));
		}
	}

	private void tick() {
		boolean touch = ticks.incrementAndGet() % 4 == 0;
		for (Map.Entry<String, Map<String, Conn>> entry : rooms.entrySet()) {
			String code = entry.getKey();
			try {
				if (touch) {
					Set<Long> users = ConcurrentHashMap.newKeySet();
					entry.getValue().values().forEach(c -> users.add(c.userId()));
					users.forEach(id -> duels.touch(code, id));
				}
				duels.tick(code);
			}
			catch (DuelException e) {
				if (DuelException.NOT_FOUND.equals(e.code())) {
					entry.getValue().values().forEach(c -> close(c, GONE));
				}
			}
			catch (RuntimeException e) {
				log.warn("Duel tick {} failed: {}", code, e.toString());
			}
		}
	}

	private Map<String, Object> state(DuelRoom room, long userId) {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("t", "state");
		m.put("room", DuelView.of(room, userId, clock.millis()));
		return m;
	}

	private static Map<String, Object> error(String code) {
		return Map.of("t", "error", "code", code);
	}

	private Conn conn(WebSocketSession session) {
		Map<String, Conn> conns = rooms.get((String) session.getAttributes().get(CODE));
		return conns == null ? null : conns.get(session.getId());
	}

	private void send(Conn conn, Map<String, Object> message) {
		if (!conn.out().isOpen()) {
			return;
		}
		try {
			conn.out().sendMessage(new TextMessage(json.writeValueAsString(message)));
		}
		catch (IOException | RuntimeException e) {
			log.debug("Duel send failed: {}", e.toString());
		}
	}

	private static void close(Conn conn, CloseStatus status) {
		try {
			conn.out().close(status);
		}
		catch (IOException | RuntimeException e) {
			log.debug("Duel close failed: {}", e.toString());
		}
	}

	@Override
	public void start() {
		ticker = Executors.newSingleThreadScheduledExecutor(Thread.ofVirtual().name("duel-tick").factory());
		ticker.scheduleWithFixedDelay(this::tick, TICK_MS, TICK_MS, TimeUnit.MILLISECONDS);
	}

	@Override
	public void stop() {
		ScheduledExecutorService t = ticker;
		if (t != null) {
			t.shutdownNow();
		}
		ticker = null;
	}

	@Override
	public boolean isRunning() {
		return ticker != null;
	}

}
