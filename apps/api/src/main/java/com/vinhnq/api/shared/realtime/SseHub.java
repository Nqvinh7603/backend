package com.vinhnq.api.shared.realtime;

import com.vinhnq.api.shared.domain.TooManyRequestsException;
import com.vinhnq.api.shared.redis.ConditionalOnRedis;
import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import java.io.IOException;
import java.time.Duration;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.SmartLifecycle;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * Open Server-Sent-Event streams of this instance, per user. A message targets one user ({@code user:<id>}) or every
 * stream whose user holds a permission ({@code perm:<key>}, staff toasts); nothing is ever broadcast to everyone, so a
 * stream can only receive its own user's events. Caps: {@link #PER_USER} streams per user (the oldest is closed, e.g.
 * many tabs) and {@link #MAX_STREAMS} per instance. A comment line every {@link #HEARTBEAT} keeps Cloudflare (100 s
 * idle limit) and the Next.js proxy from cutting an idle stream; a stream ends after {@link #MAX_AGE} and the browser
 * reconnects, which re-checks the session.
 */
@Component
@ConditionalOnRedis
@Slf4j
public class SseHub implements SmartLifecycle {

	public static final int PER_USER = 5;

	public static final int MAX_STREAMS = 1000;

	public static final Duration HEARTBEAT = Duration.ofSeconds(25);

	public static final Duration MAX_AGE = Duration.ofMinutes(30);

	private record Stream(long userId, Set<String> permissions, SseEmitter emitter) {
	}

	private final Map<Long, Deque<Stream>> byUser = new ConcurrentHashMap<>();

	private final AtomicInteger open = new AtomicInteger();

	private ScheduledExecutorService ticker;

	private volatile boolean running;

	SseHub(ClusterBus bus, MeterRegistry metrics) {
		bus.on(ClusterMessage.LIVE, this::deliver);
		Gauge.builder("sr.sse.streams", open, AtomicInteger::get).description("Open SSE streams").register(metrics);
	}

	/** Opens a stream for a signed-in user; {@code permissions} are the keys it may receive staff events for. */
	public SseEmitter open(long userId, Set<String> permissions) {
		if (open.get() >= MAX_STREAMS) {
			throw new TooManyRequestsException("Too many live connections", Duration.ofSeconds(30));
		}
		SseEmitter emitter = new SseEmitter(MAX_AGE.toMillis());
		Stream stream = new Stream(userId, Set.copyOf(permissions), emitter);
		Stream evicted = null;
		Deque<Stream> streams = byUser.computeIfAbsent(userId, k -> new ArrayDeque<>());
		synchronized (streams) {
			streams.addLast(stream);
			if (streams.size() > PER_USER) {
				evicted = streams.pollFirst();
			}
		}
		open.incrementAndGet();
		Runnable cleanup = () -> remove(stream);
		emitter.onCompletion(cleanup);
		emitter.onTimeout(cleanup);
		emitter.onError(e -> cleanup.run());
		if (evicted != null) {
			evicted.emitter().complete();
		}
		try {
			emitter.send(SseEmitter.event().reconnectTime(5000).name("ready").data("{}", MediaType.APPLICATION_JSON));
		}
		catch (IOException e) {
			remove(stream);
		}
		return emitter;
	}

	private void remove(Stream stream) {
		Deque<Stream> streams = byUser.get(stream.userId());
		if (streams == null) {
			return;
		}
		boolean removed;
		synchronized (streams) {
			removed = streams.remove(stream);
			if (streams.isEmpty()) {
				byUser.remove(stream.userId(), streams);
			}
		}
		if (removed) {
			open.decrementAndGet();
		}
	}

	void deliver(ClusterMessage message) {
		String target = message.target();
		if (target == null) {
			return;
		}
		if (target.startsWith("user:")) {
			long userId;
			try {
				userId = Long.parseLong(target.substring(5));
			}
			catch (NumberFormatException e) {
				return;
			}
			for (Stream s : snapshot(byUser.get(userId))) {
				send(s, message);
			}
		}
		else if (target.startsWith("perm:")) {
			String permission = target.substring(5);
			for (Deque<Stream> streams : byUser.values()) {
				for (Stream s : snapshot(streams)) {
					if (s.permissions().contains(permission)) {
						send(s, message);
					}
				}
			}
		}
	}

	private static List<Stream> snapshot(Deque<Stream> streams) {
		if (streams == null) {
			return List.of();
		}
		synchronized (streams) {
			return List.copyOf(streams);
		}
	}

	private void send(Stream s, ClusterMessage message) {
		try {
			s.emitter()
				.send(SseEmitter.event()
					.id(message.id())
					.name(message.type())
					.data(message.data(), MediaType.APPLICATION_JSON));
		}
		catch (IOException | IllegalStateException e) {
			remove(s);
		}
	}

	/** Streams open on this instance for one user (tests, metrics). */
	public int openFor(long userId) {
		return snapshot(byUser.get(userId)).size();
	}

	public int openStreams() {
		return open.get();
	}

	private void heartbeat() {
		for (Deque<Stream> streams : byUser.values()) {
			for (Stream s : snapshot(streams)) {
				try {
					s.emitter().send(SseEmitter.event().comment("hb"));
				}
				catch (IOException | IllegalStateException e) {
					remove(s);
				}
			}
		}
	}

	@Override
	public void start() {
		running = true;
		ticker = Executors.newSingleThreadScheduledExecutor(Thread.ofVirtual().name("sse-heartbeat").factory());
		ticker.scheduleAtFixedRate(this::heartbeat, HEARTBEAT.toSeconds(), HEARTBEAT.toSeconds(), TimeUnit.SECONDS);
	}

	/** Shutdown (deploy): end every stream so browsers reconnect to the new color at once. */
	@Override
	public void stop() {
		running = false;
		if (ticker != null) {
			ticker.shutdownNow();
		}
		for (Deque<Stream> streams : byUser.values()) {
			for (Stream s : snapshot(streams)) {
				s.emitter().complete();
			}
		}
	}

	@Override
	public boolean isRunning() {
		return running;
	}

}
