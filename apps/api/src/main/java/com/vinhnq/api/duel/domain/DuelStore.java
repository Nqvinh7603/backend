package com.vinhnq.api.duel.domain;

import java.time.Duration;
import java.util.List;
import java.util.Optional;

/**
 * Where live rooms, connections and the quick-match queue live: Redis when REDIS_URL is set (every API instance sees
 * the same rooms), else this instance's memory. Every method of the Redis store throws {@link DuelException}
 * {@code duel_unavailable} while Redis is unreachable: duels pause rather than split between instances.
 */
public interface DuelStore {

	Optional<DuelRoom> find(String code);

	/** Stores a new room; false when the code is taken. */
	boolean create(DuelRoom room, Duration ttl);

	/**
	 * Writes {@code room} (whose version the caller already bumped) only if the stored version is still
	 * {@code expectedVersion}; false = someone else wrote first (re-read and retry).
	 */
	boolean replace(DuelRoom room, long expectedVersion, Duration ttl);

	/** The member has an open connection to the room (refreshed while it stays open). */
	void touch(String code, long userId, Duration ttl);

	/** The member's last connection to the room on this instance closed. */
	void leave(String code, long userId);

	boolean present(String code, long userId);

	/** A short exclusive lock (quick-match pairing); false = held by someone else. */
	boolean lock(String name, Duration ttl);

	void unlock(String name);

	List<QueueEntry> queue();

	void enqueue(QueueEntry entry);

	void dequeue(long userId);

	/** Shared between instances (Redis) or local to this one (memory). */
	boolean shared();

	/**
	 * A member waiting for an opponent. level: junior | mid | senior | null (any); matchedCode: the room once paired.
	 */
	record QueueEntry(long userId, String name, String alias, String level, long since, long seenAt,
			String matchedCode) {
	}

}
