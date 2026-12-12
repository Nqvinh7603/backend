package com.vinhnq.api.shared.realtime;

import com.vinhnq.api.shared.redis.ConditionalOnRedis;
import com.vinhnq.api.shared.redis.RedisGateway;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;
import lombok.extern.slf4j.Slf4j;
import org.postgresql.PGConnection;
import org.postgresql.PGNotification;
import org.springframework.boot.jdbc.autoconfigure.JdbcConnectionDetails;
import org.springframework.context.SmartLifecycle;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * Fan-out between API instances: Redis pub/sub first; while Redis is unreachable, Postgres {@code NOTIFY} (every
 * instance always {@code LISTEN}s too, on one dedicated connection outside the Hikari pool, so the fallback needs no
 * switch-over). A message goes out on exactly one of the two; receivers drop their own messages (handled locally
 * already).
 * <p>
 * {@link #publish} never blocks the caller: local delivery and the remote send run on a virtual thread, which also
 * keeps the 25 ms round trip to Redis off request threads and outside the caller's transaction (a NOTIFY sent inside an
 * after-commit callback would otherwise join the finished transaction and never be delivered).
 */
@Component
@ConditionalOnRedis
@Slf4j
public class ClusterBus implements SmartLifecycle {

	static final String CHANNEL = "sr:bus";

	static final String PG_CHANNEL = "sr_bus";

	/** Postgres NOTIFY payloads are capped at 8000 bytes. */
	private static final int PG_MAX_BYTES = 7900;

	private final String origin = UUID.randomUUID().toString();

	private final RedisGateway redis;

	private final JdbcTemplate jdbc;

	private final JdbcConnectionDetails db;

	private final JsonMapper json;

	private final Map<String, Consumer<ClusterMessage>> handlers = new ConcurrentHashMap<>();

	private volatile ExecutorService workers = Executors.newVirtualThreadPerTaskExecutor();

	private volatile boolean running;

	private volatile Thread listener;

	ClusterBus(RedisGateway redis, JdbcTemplate jdbc, JdbcConnectionDetails db, JsonMapper json) {
		this.redis = redis;
		this.jdbc = jdbc;
		this.db = db;
		this.json = json;
		redis.subscribe(CHANNEL, this::receive); // once: the gateway re-subscribes after every reconnect / restart
	}

	/** One handler per kind ({@link ClusterMessage#LIVE}, {@link ClusterMessage#CACHE}). */
	public void on(String kind, Consumer<ClusterMessage> handler) {
		handlers.put(kind, handler);
	}

	public String origin() {
		return origin;
	}

	/** Delivers here and to every other instance, asynchronously. */
	public void publish(String kind, String target, String type, Map<String, Object> data) {
		ClusterMessage message = new ClusterMessage(UUID.randomUUID().toString(), origin, kind, target, type,
				data == null ? Map.of() : data);
		workers.execute(() -> {
			dispatch(message);
			sendRemote(message);
		});
	}

	void sendRemote(ClusterMessage message) {
		String payload = json.writeValueAsString(message);
		if (redis.publish(CHANNEL, payload)) {
			return;
		}
		if (payload.getBytes(StandardCharsets.UTF_8).length > PG_MAX_BYTES) {
			log.warn("Cluster message {} too large for the Postgres fallback; delivered on this instance only",
					message.type());
			return;
		}
		try {
			jdbc.queryForObject("select pg_notify(?, ?)", Object.class, PG_CHANNEL, payload);
		}
		catch (RuntimeException e) {
			log.warn("Cluster message {} not sent (Redis and Postgres NOTIFY failed): {}", message.type(), e.toString());
		}
	}

	private void receive(String payload) {
		ClusterMessage message;
		try {
			message = json.readValue(payload, ClusterMessage.class);
		}
		catch (RuntimeException e) {
			log.warn("Unreadable cluster message dropped: {}", e.getClass().getSimpleName());
			return;
		}
		if (origin.equals(message.origin())) {
			return;
		}
		workers.execute(() -> dispatch(message));
	}

	private void dispatch(ClusterMessage message) {
		Consumer<ClusterMessage> handler = handlers.get(message.kind());
		if (handler == null) {
			return;
		}
		try {
			handler.accept(message);
		}
		catch (RuntimeException e) {
			log.warn("Cluster message {} handler failed: {}", message.type(), e.toString());
		}
	}

	@Override
	public void start() {
		if (workers.isShutdown()) {
			workers = Executors.newVirtualThreadPerTaskExecutor(); // restarted (e.g. a paused test context)
		}
		running = true;
		listener = Thread.ofVirtual().name("pg-listen").start(this::listenLoop);
	}

	/** LISTEN on a connection of its own (not from the 5-connection pool), reconnecting with backoff. */
	private void listenLoop() {
		long backoffMs = 1000;
		while (running) {
			try (Connection c = DriverManager.getConnection(db.getJdbcUrl(), db.getUsername(), db.getPassword())) {
				try (Statement s = c.createStatement()) {
					s.execute("LISTEN " + PG_CHANNEL);
				}
				PGConnection pg = c.unwrap(PGConnection.class);
				backoffMs = 1000;
				while (running) {
					PGNotification[] notes = pg.getNotifications(10_000);
					if (notes != null) {
						for (PGNotification n : notes) {
							receive(n.getParameter());
						}
					}
				}
			}
			catch (SQLException | RuntimeException e) {
				if (!running) {
					return;
				}
				log.warn("Postgres LISTEN connection lost ({}); retrying in {} ms", e.getClass().getSimpleName(),
						backoffMs);
				try {
					Thread.sleep(backoffMs);
				}
				catch (InterruptedException ie) {
					Thread.currentThread().interrupt();
					return;
				}
				backoffMs = Math.min(30_000, backoffMs * 2);
			}
		}
	}

	@Override
	public void stop() {
		running = false;
		Thread t = listener;
		if (t != null) {
			t.interrupt();
		}
		workers.shutdown();
		try {
			workers.awaitTermination(2, TimeUnit.SECONDS);
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
		}
	}

	@Override
	public boolean isRunning() {
		return running;
	}

}
