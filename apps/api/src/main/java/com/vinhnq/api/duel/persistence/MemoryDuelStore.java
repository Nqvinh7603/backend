package com.vinhnq.api.duel.persistence;

import com.vinhnq.api.duel.domain.DuelRoom;
import com.vinhnq.api.duel.domain.DuelStore;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.LongSupplier;
import tools.jackson.databind.json.JsonMapper;

/**
 * Rooms in this instance's memory, used only while REDIS_URL is unset (development, or a single instance). Same
 * semantics as Redis (JSON copies, compare-and-set, TTLs), so the service code is identical. Not shared: during a
 * blue/green switch, rooms of the old instance end with it (players see "room not found" and start a new one).
 */
class MemoryDuelStore implements DuelStore {

	private record Stored(long version, String json, long expiresAt) {
	}

	private final JsonMapper json;

	private final LongSupplier clock;

	private final Map<String, Stored> rooms = new ConcurrentHashMap<>();

	private final Map<String, Long> presence = new ConcurrentHashMap<>();

	private final Map<String, Long> locks = new ConcurrentHashMap<>();

	private final Map<Long, QueueEntry> queue = new ConcurrentHashMap<>();

	MemoryDuelStore(JsonMapper json, LongSupplier clock) {
		this.json = json;
		this.clock = clock;
	}

	@Override
	public Optional<DuelRoom> find(String code) {
		Stored s = live(code);
		return s == null ? Optional.empty() : Optional.of(json.readValue(s.json(), DuelRoom.class));
	}

	private Stored live(String code) {
		Stored s = rooms.get(code);
		if (s != null && s.expiresAt() <= clock.getAsLong()) {
			rooms.remove(code, s);
			return null;
		}
		return s;
	}

	@Override
	public boolean create(DuelRoom room, Duration ttl) {
		room.version = 1;
		sweep();
		live(room.code);
		return rooms.putIfAbsent(room.code, stored(room, ttl)) == null;
	}

	@Override
	public boolean replace(DuelRoom room, long expectedVersion, Duration ttl) {
		boolean[] written = { false };
		rooms.computeIfPresent(room.code, (code, current) -> {
			if (current.version() != expectedVersion || current.expiresAt() <= clock.getAsLong()) {
				return current;
			}
			written[0] = true;
			return stored(room, ttl);
		});
		return written[0];
	}

	private Stored stored(DuelRoom room, Duration ttl) {
		return new Stored(room.version, json.writeValueAsString(room), clock.getAsLong() + ttl.toMillis());
	}

	/** Drops expired rooms and connections now and then (on room creation), so memory never grows unbounded. */
	private void sweep() {
		long now = clock.getAsLong();
		rooms.values().removeIf(s -> s.expiresAt() <= now);
		presence.values().removeIf(until -> until <= now);
		locks.values().removeIf(until -> until <= now);
	}

	@Override
	public void touch(String code, long userId, Duration ttl) {
		presence.put(code + ":" + userId, clock.getAsLong() + ttl.toMillis());
	}

	@Override
	public void leave(String code, long userId) {
		presence.remove(code + ":" + userId);
	}

	@Override
	public boolean present(String code, long userId) {
		Long until = presence.get(code + ":" + userId);
		return until != null && until > clock.getAsLong();
	}

	@Override
	public boolean lock(String name, Duration ttl) {
		long now = clock.getAsLong();
		boolean[] got = { false };
		locks.compute(name, (k, until) -> {
			if (until != null && until > now) {
				return until;
			}
			got[0] = true;
			return now + ttl.toMillis();
		});
		return got[0];
	}

	@Override
	public void unlock(String name) {
		locks.remove(name);
	}

	@Override
	public List<QueueEntry> queue() {
		return new ArrayList<>(queue.values());
	}

	@Override
	public void enqueue(QueueEntry entry) {
		queue.put(entry.userId(), entry);
	}

	@Override
	public void dequeue(long userId) {
		queue.remove(userId);
	}

	@Override
	public boolean shared() {
		return false;
	}

}
