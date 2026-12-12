package com.vinhnq.api.shared.redis;

import io.lettuce.core.ClientOptions;
import io.lettuce.core.RedisClient;
import io.lettuce.core.RedisURI;
import io.lettuce.core.SocketOptions;
import io.lettuce.core.SslOptions;
import io.lettuce.core.TimeoutOptions;
import io.lettuce.core.api.StatefulRedisConnection;
import io.lettuce.core.api.sync.RedisCommands;
import io.lettuce.core.pubsub.RedisPubSubAdapter;
import io.lettuce.core.pubsub.StatefulRedisPubSubConnection;
import io.lettuce.core.resource.ClientResources;
import io.lettuce.core.resource.DefaultClientResources;
import java.io.File;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;
import java.util.function.Function;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.SmartLifecycle;
import org.springframework.stereotype.Component;

/**
 * The one Redis client of the app, with a small circuit breaker: any failure (timeout, refused, auth) opens it for
 * {@link RedisProperties#openFor()}, during which {@link #call} answers empty at once and callers use their Postgres /
 * in-memory fallback. Startup never waits for Redis: the first connect runs in the background and is retried, so a
 * Redis outage at deploy time only means "degraded", never "down".
 * <p>
 * Commands use one shared connection (Lettuce multiplexes it; commands are tiny); pub/sub has its own connection, which
 * Lettuce re-subscribes after a reconnect. Listeners are called on a Lettuce I/O thread and must hand work off.
 */
@Component
@ConditionalOnRedis
@Slf4j
public class RedisGateway implements SmartLifecycle {

	private final RedisProperties props;

	private final Map<String, List<Consumer<String>>> listeners = new ConcurrentHashMap<>();

	private ClientResources resources;

	private RedisClient client;

	private ScheduledExecutorService connector;

	private volatile StatefulRedisConnection<String, String> connection;

	private volatile StatefulRedisPubSubConnection<String, String> pubSub;

	private volatile long openUntil;

	private volatile boolean degraded;

	private volatile String lastError = "not connected yet";

	private volatile boolean running;

	RedisGateway(RedisProperties props) {
		this.props = props;
	}

	@Override
	public void start() {
		resources = DefaultClientResources.builder().ioThreadPoolSize(2).computationThreadPoolSize(2).build();
		RedisURI.Builder uri = RedisURI.builder(RedisURI.create(props.url())).withTimeout(props.commandTimeout());
		if (props.password() != null && !props.password().isBlank()) {
			uri.withPassword(props.password().toCharArray());
		}
		client = RedisClient.create(resources, uri.build());
		ClientOptions.Builder options = ClientOptions.builder()
			.autoReconnect(true)
			.disconnectedBehavior(ClientOptions.DisconnectedBehavior.REJECT_COMMANDS)
			.socketOptions(SocketOptions.builder().connectTimeout(props.connectTimeout()).keepAlive(true).build())
			.timeoutOptions(TimeoutOptions.enabled(props.commandTimeout()));
		if (props.caFile() != null && !props.caFile().isBlank()) {
			options.sslOptions(SslOptions.builder().jdkSslProvider().trustManager(new File(props.caFile())).build());
		}
		client.setOptions(options.build());
		connector = Executors.newSingleThreadScheduledExecutor(Thread.ofVirtual().name("redis-connect").factory());
		running = true;
		connector.scheduleWithFixedDelay(this::ensureConnected, 0, Math.max(1, props.openFor().toSeconds()),
				TimeUnit.SECONDS);
	}

	private void ensureConnected() {
		if (!running) {
			return;
		}
		try {
			if (connection == null) {
				connection = client.connect();
			}
			if (pubSub == null) {
				StatefulRedisPubSubConnection<String, String> ps = client.connectPubSub();
				ps.addListener(new RedisPubSubAdapter<>() {

					@Override
					public void message(String channel, String message) {
						for (Consumer<String> listener : listeners.getOrDefault(channel, List.of())) {
							try {
								listener.accept(message);
							}
							catch (RuntimeException e) {
								log.warn("Redis listener on {} failed: {}", channel, e.toString());
							}
						}
					}

				});
				if (!listeners.isEmpty()) {
					ps.sync().subscribe(listeners.keySet().toArray(String[]::new));
				}
				pubSub = ps;
			}
			if (degraded || openUntil == 0) {
				ping();
			}
		}
		catch (RuntimeException e) {
			markDown(e);
		}
	}

	/** Round trip in ms, or empty when Redis is unavailable (also refreshes the breaker). */
	public Optional<Long> ping() {
		long start = System.nanoTime();
		return call(RedisCommands::ping).map(pong -> Duration.ofNanos(System.nanoTime() - start).toMillis());
	}

	/**
	 * Runs one command batch; empty when Redis is off, unreachable, or the breaker is open. {@code command} must not
	 * return null.
	 */
	public <T> Optional<T> call(Function<RedisCommands<String, String>, T> command) {
		StatefulRedisConnection<String, String> c = connection;
		if (c == null || System.currentTimeMillis() < openUntil) {
			return Optional.empty();
		}
		try {
			T result = command.apply(c.sync());
			markUp();
			return Optional.of(result);
		}
		catch (RuntimeException e) {
			markDown(e);
			return Optional.empty();
		}
	}

	/** Fire-and-forget publish; false = not sent (caller falls back). */
	public boolean publish(String channel, String message) {
		return call(c -> c.publish(channel, message)).isPresent();
	}

	/** Registers a listener for a channel (also after a reconnect). Called on a Lettuce thread: hand work off. */
	public void subscribe(String channel, Consumer<String> listener) {
		boolean first = !listeners.containsKey(channel);
		listeners.computeIfAbsent(channel, k -> new CopyOnWriteArrayList<>()).add(listener);
		StatefulRedisPubSubConnection<String, String> ps = pubSub;
		if (first && ps != null) {
			try {
				ps.sync().subscribe(channel);
			}
			catch (RuntimeException e) {
				markDown(e);
			}
		}
	}

	/** Usable right now (connected and breaker closed). */
	public boolean available() {
		return connection != null && connection.isOpen() && System.currentTimeMillis() >= openUntil;
	}

	public boolean subscribed() {
		return pubSub != null && pubSub.isOpen();
	}

	public String lastError() {
		return degraded ? lastError : null;
	}

	private void markUp() {
		if (degraded) {
			log.info("Redis is reachable again; Redis-backed features resume");
		}
		degraded = false;
		openUntil = 1;
	}

	private void markDown(RuntimeException e) {
		openUntil = System.currentTimeMillis() + props.openFor().toMillis();
		lastError = e.getClass().getSimpleName();
		if (!degraded) {
			// Never the message: it can echo the URI. The class name says enough (timeout, connection, auth).
			log.warn("Redis unavailable ({}); using Postgres / in-memory fallbacks for {}", lastError, props.openFor());
		}
		degraded = true;
	}

	@Override
	public void stop() {
		running = false;
		if (connector != null) {
			connector.shutdownNow();
		}
		try {
			if (pubSub != null) {
				pubSub.close();
				pubSub = null;
			}
			if (connection != null) {
				connection.close();
				connection = null;
			}
			if (client != null) {
				client.shutdown(Duration.ZERO, Duration.ofSeconds(2));
			}
			if (resources != null) {
				resources.shutdown(0, 2, TimeUnit.SECONDS);
			}
		}
		catch (RuntimeException e) {
			log.debug("Redis shutdown: {}", e.toString());
		}
	}

	@Override
	public boolean isRunning() {
		return running;
	}

}
