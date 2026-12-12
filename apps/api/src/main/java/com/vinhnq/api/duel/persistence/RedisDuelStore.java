package com.vinhnq.api.duel.persistence;

import com.vinhnq.api.duel.domain.DuelException;
import com.vinhnq.api.duel.domain.DuelRoom;
import com.vinhnq.api.duel.domain.DuelStore;
import com.vinhnq.api.shared.redis.RedisGateway;
import io.lettuce.core.ScriptOutputType;
import io.lettuce.core.SetArgs;
import io.lettuce.core.api.sync.RedisCommands;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import tools.jackson.databind.json.JsonMapper;

/**
 * Rooms in Redis: one hash per room ({@code v} version, {@code s} the JSON) with a TTL, written by a compare-and-set
 * script so blue and green may both tick a room. Connections: one key per (room, member) with a short TTL, refreshed
 * while the socket is open. Queue: one hash (member id → entry). Any Redis failure = {@code duel_unavailable}.
 */
class RedisDuelStore implements DuelStore {

	/** KEYS[1] room; ARGV expected version, new version, JSON, TTL ms. 1 = written, 0 = stale. */
	static final String CAS = """
			local v = redis.call('HGET', KEYS[1], 'v')
			if (v or '0') ~= ARGV[1] then return 0 end
			redis.call('HSET', KEYS[1], 'v', ARGV[2], 's', ARGV[3])
			redis.call('PEXPIRE', KEYS[1], ARGV[4])
			return 1
			""";

	private static final String ROOM = "sr:duel:r:";

	private static final String PRESENT = "sr:duel:p:";

	private static final String QUEUE = "sr:duel:q";

	private static final String LOCK = "sr:duel:lock:";

	private final RedisGateway redis;

	private final JsonMapper json;

	RedisDuelStore(RedisGateway redis, JsonMapper json) {
		this.redis = redis;
		this.json = json;
	}

	private <T> T call(Function<RedisCommands<String, String>, T> command) {
		return redis.call(command).orElseThrow(DuelException::unavailable);
	}

	@Override
	public Optional<DuelRoom> find(String code) {
		Optional<String> stored = call(c -> Optional.ofNullable(c.hget(ROOM + code, "s")));
		return stored.map(s -> json.readValue(s, DuelRoom.class));
	}

	@Override
	public boolean create(DuelRoom room, Duration ttl) {
		room.version = 1;
		return write(room, 0, ttl);
	}

	@Override
	public boolean replace(DuelRoom room, long expectedVersion, Duration ttl) {
		return write(room, expectedVersion, ttl);
	}

	private boolean write(DuelRoom room, long expected, Duration ttl) {
		String body = json.writeValueAsString(room);
		Long written = call(c -> c.<Long>eval(CAS, ScriptOutputType.INTEGER, new String[] { ROOM + room.code },
				Long.toString(expected), Long.toString(room.version), body,
				Long.toString(Math.max(1000, ttl.toMillis()))));
		return written == 1L;
	}

	@Override
	public void touch(String code, long userId, Duration ttl) {
		call(c -> c.set(PRESENT + code + ":" + userId, "1", SetArgs.Builder.px(ttl.toMillis())));
	}

	@Override
	public void leave(String code, long userId) {
		call(c -> c.del(PRESENT + code + ":" + userId));
	}

	@Override
	public boolean present(String code, long userId) {
		return call(c -> c.exists(PRESENT + code + ":" + userId)) > 0;
	}

	@Override
	public boolean lock(String name, Duration ttl) {
		return "OK".equals(call(c -> Optional.ofNullable(c.set(LOCK + name, "1", SetArgs.Builder.nx().px(ttl.toMillis()))))
			.orElse(null));
	}

	@Override
	public void unlock(String name) {
		call(c -> c.del(LOCK + name));
	}

	@Override
	public List<QueueEntry> queue() {
		Map<String, String> all = call(c -> c.hgetall(QUEUE));
		return all.values().stream().map(s -> json.readValue(s, QueueEntry.class)).toList();
	}

	@Override
	public void enqueue(QueueEntry entry) {
		String body = json.writeValueAsString(entry);
		call(c -> c.hset(QUEUE, Long.toString(entry.userId()), body));
	}

	@Override
	public void dequeue(long userId) {
		call(c -> c.hdel(QUEUE, Long.toString(userId)));
	}

	@Override
	public boolean shared() {
		return true;
	}

}
