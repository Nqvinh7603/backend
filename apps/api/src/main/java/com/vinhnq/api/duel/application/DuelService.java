package com.vinhnq.api.duel.application;

import com.vinhnq.api.content.application.ContentStatusService;
import com.vinhnq.api.content.domain.Access;
import com.vinhnq.api.content.domain.QuizQuestion;
import com.vinhnq.api.duel.domain.DuelException;
import com.vinhnq.api.duel.domain.DuelPhase;
import com.vinhnq.api.duel.domain.DuelResult;
import com.vinhnq.api.duel.domain.DuelRoom;
import com.vinhnq.api.duel.domain.DuelRules;
import com.vinhnq.api.duel.domain.DuelRules.AnswerResult;
import com.vinhnq.api.duel.domain.DuelSettings;
import com.vinhnq.api.duel.domain.DuelStore;
import com.vinhnq.api.duel.domain.DuelStore.QueueEntry;
import com.vinhnq.api.duel.domain.DuelView;
import com.vinhnq.api.duel.persistence.DuelRepository;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.ratelimit.RateLimiter;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.function.Predicate;
import java.util.function.ToIntFunction;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

/**
 * "Đấu nhanh 1v1": rooms, answers, the clock, quick match. The server is authoritative: it picks the questions, keeps
 * the right answers, timestamps every answer with its own clock and decides every transition ({@link DuelRules}).
 * Every change is a read → apply → compare-and-set write on the store, then a fan-out so each instance pushes the new
 * state ({@link DuelView}, per viewer) to its sockets. Only finished duels are written to Postgres.
 */
@Service
@Slf4j
public class DuelService {

	public static final Set<String> LEVELS = Set.of("junior", "mid", "senior");

	static final ZoneId VIETNAM = ZoneId.of("Asia/Ho_Chi_Minh");

	/** Lower-case letters and digits without 0/o, 1/l/i: easy to read out or type from a phone. */
	private static final char[] CODE_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz".toCharArray();

	private static final int CODE_LENGTH = 6;

	/** Finished rooms stay readable this long (result screen, rematch). */
	private static final Duration AFTER_END = Duration.ofMinutes(10);

	private static final Duration QUEUE_STALE = Duration.ofSeconds(10);

	private static final Duration ADJACENT_AFTER = Duration.ofSeconds(15);

	private final SecureRandom random = new SecureRandom();

	private final DuelStore store;

	private final DuelRepository duels;

	private final DuelFanout fanout;

	private final ContentStatusService content;

	private final RateLimiter limiter;

	private final Clock clock;

	private final DuelProperties props;

	private final DuelSettings settings;

	private final RateLimiter.Limit createLimit;

	private final RateLimiter.Limit quickLimit;

	private final RateLimiter.Limit messageLimit;

	DuelService(DuelStore store, DuelRepository duels, DuelFanout fanout, ContentStatusService content,
			RateLimiter limiter, Clock clock, DuelProperties props) {
		this.store = store;
		this.duels = duels;
		this.fanout = fanout;
		this.content = content;
		this.limiter = limiter;
		this.clock = clock;
		this.props = props;
		this.settings = props.settings();
		this.createLimit = new RateLimiter.Limit("duel-create", props.createPerHour(), Duration.ofHours(1));
		this.quickLimit = new RateLimiter.Limit("duel-quick", 600, Duration.ofHours(1));
		this.messageLimit = new RateLimiter.Limit("duel-msg", props.messagesPer10s(), Duration.ofSeconds(10));
	}

	public DuelSettings settings() {
		return settings;
	}

	public Duration presenceTtl() {
		return props.presenceTtl();
	}

	// --- rooms ----------------------------------------------------------------------------------------------

	/** Opens a room (topic / level null = any) with the host seated; 429 past the hourly limit. */
	public DuelView create(long userId, String topic, String level) {
		limiter.require(createLimit, Long.toString(userId), true);
		DuelRoom room = open(userId, normalizeTopic(topic), normalizeLevel(level), null, null);
		return DuelView.of(room, userId, now());
	}

	private DuelRoom open(long hostId, String topic, String level, Long reservedFor, DuelRoom.Seat guest) {
		List<DuelRoom.Slot> questions = pickQuestions(topic, level);
		long now = now();
		for (int attempt = 0; attempt < 5; attempt++) {
			DuelRoom room = DuelRules.open(newCode(), seat(hostId), topic, level, questions, reservedFor, now,
					settings);
			room.guest = guest;
			if (store.create(room, ttl(room, now))) {
				return room;
			}
		}
		throw DuelException.unavailable();
	}

	/** The room as this viewer may see it (null = a guest or anyone not seated: names and scores only). */
	public DuelView view(String code, Long viewerId) {
		return DuelView.of(find(code), viewerId, now());
	}

	public Optional<DuelRoom> room(String code) {
		return validCode(code) ? store.find(code) : Optional.empty();
	}

	private DuelRoom find(String code) {
		return room(code).orElseThrow(DuelException::notFound);
	}

	/** Takes the free seat (idempotent for a seated player). */
	public DuelView join(String code, long userId) {
		DuelRoom.Seat guest = seat(userId);
		DuelRoom room = mutate(code, r -> DuelRules.join(r, guest));
		return DuelView.of(room, userId, now());
	}

	/**
	 * An answer from a socket. Accepted only for the current question while its timer runs, once per player; anything
	 * else is refused (and changes nothing).
	 */
	public AnswerResult answer(String code, long userId, int question, int shown) {
		AnswerResult[] result = { AnswerResult.INVALID };
		mutate(code, room -> {
			result[0] = DuelRules.answer(room, userId, question, shown, now(), settings);
			return result[0] == AnswerResult.ACCEPTED;
		});
		return result[0];
	}

	/** Moves a room on by the clock and the connections (called by every instance holding a socket of it). */
	public void tick(String code) {
		DuelRoom current = find(code);
		long now = now();
		// Cheap pre-check, so an idle tick costs one read: nothing is due and nobody can have come or gone.
		if (current.phase.over() || (!due(current, now) && current.phase == DuelPhase.WAITING && current.guest == null)) {
			return;
		}
		mutate(code, room -> DuelRules.tick(room, now(), id -> store.present(code, id), settings));
	}

	private static boolean due(DuelRoom room, long now) {
		return now >= room.phaseEndsAt || now >= room.expiresAt;
	}

	/** Asks for a rematch: a new room with the same topic and level, kept for the opponent. Returns its code. */
	public String rematch(String code, long userId) {
		DuelRoom old = find(code);
		if (!DuelRules.canRematch(old, userId)) {
			throw DuelException.closed();
		}
		if (old.nextCode != null) {
			return old.nextCode;
		}
		limiter.require(createLimit, Long.toString(userId), true);
		DuelRoom.Seat opponent = old.host.id == userId ? old.guest : old.host;
		DuelRoom next = open(userId, old.topic, old.level, opponent.id, null);
		Integer seat = old.seatIndexOf(userId);
		DuelRoom updated = mutate(code, room -> {
			if (room.nextCode != null) {
				return false;
			}
			room.nextCode = next.code;
			room.rematchSeat = seat;
			return true;
		});
		return updated.nextCode;
	}

	public void touch(String code, long userId) {
		store.touch(code, userId, props.presenceTtl());
	}

	public void leave(String code, long userId) {
		store.leave(code, userId);
	}

	/** Takes a token of the per-connection message bucket. */
	public boolean allowMessage(String connectionId) {
		return limiter.take(messageLimit, connectionId, true).allowed();
	}

	// --- quick match ----------------------------------------------------------------------------------------

	/** status: WAITING (poll again), MATCHED (code set) or TIMEOUT (invite a friend instead). */
	public record Quick(String status, String code, long waitedMillis) {
	}

	/**
	 * Quick match, polled by the lobby every ~2 s: pairs two waiting members of the same level (or one "any"; adjacent
	 * levels after 15 s) under a short lock; gives up after {@link DuelProperties#quickWait()}.
	 */
	public Quick quick(long userId, String level) {
		limiter.require(quickLimit, Long.toString(userId), true);
		String wanted = normalizeLevel(level);
		long now = now();
		if (!store.lock("match", Duration.ofSeconds(2))) {
			sleep();
			if (!store.lock("match", Duration.ofSeconds(2))) {
				return new Quick("WAITING", null, 0);
			}
		}
		try {
			List<QueueEntry> queue = store.queue();
			QueueEntry mine = null;
			for (QueueEntry e : queue) {
				if (e.userId() == userId) {
					mine = e;
				}
				else if (e.matchedCode() == null && now - e.seenAt() > QUEUE_STALE.toMillis()) {
					store.dequeue(e.userId()); // left the lobby without cancelling
				}
			}
			if (mine != null && mine.matchedCode() != null) {
				store.dequeue(userId);
				return new Quick("MATCHED", mine.matchedCode(), now - mine.since());
			}
			long since = mine == null ? now : mine.since();
			if (now - since >= props.quickWait().toMillis()) {
				store.dequeue(userId);
				return new Quick("TIMEOUT", null, now - since);
			}
			boolean adjacentOk = now - since >= ADJACENT_AFTER.toMillis();
			Optional<QueueEntry> partner = queue.stream()
				.filter(e -> e.userId() != userId && e.matchedCode() == null
						&& now - e.seenAt() <= QUEUE_STALE.toMillis())
				.filter(e -> compatible(wanted, e.level(), adjacentOk || now - e.since() >= ADJACENT_AFTER.toMillis()))
				.min(Comparator.comparingLong(QueueEntry::since));
			if (partner.isPresent()) {
				QueueEntry other = partner.get();
				String roomLevel = wanted != null ? wanted : other.level();
				DuelRoom room = open(other.userId(), null, roomLevel, null, seat(userId));
				store.enqueue(new QueueEntry(other.userId(), other.name(), other.alias(), other.level(), other.since(),
						other.seenAt(), room.code));
				store.dequeue(userId);
				fanout.changed(room.code);
				return new Quick("MATCHED", room.code, now - since);
			}
			store.enqueue(new QueueEntry(userId, null, null, wanted, since, now, null));
			return new Quick("WAITING", null, now - since);
		}
		finally {
			store.unlock("match");
		}
	}

	public void cancelQuick(long userId) {
		store.dequeue(userId);
	}

	static boolean compatible(String a, String b, boolean adjacentOk) {
		if (a == null || b == null || a.equals(b)) {
			return true;
		}
		ToIntFunction<String> rank = l -> switch (l) {
			case "junior" -> 0;
			case "mid" -> 1;
			default -> 2;
		};
		return adjacentOk && Math.abs(rank.applyAsInt(a) - rank.applyAsInt(b)) == 1;
	}

	private static void sleep() {
		try {
			Thread.sleep(60);
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
		}
	}

	// --- results --------------------------------------------------------------------------------------------

	public Optional<DuelResult> result(String code) {
		return validCode(code) ? duels.result(code) : Optional.empty();
	}

	public DuelResult.Stats stats(long userId) {
		return duels.stats(userId);
	}

	public DuelResult.AdminStats adminStats() {
		LocalDate today = LocalDate.now(clock.withZone(VIETNAM));
		Instant day = today.atStartOfDay(VIETNAM).toInstant();
		return duels.adminStats(day, today.minusDays(6).atStartOfDay(VIETNAM).toInstant());
	}

	// --- helpers --------------------------------------------------------------------------------------------

	/** read → change → compare-and-set, retried on a conflict; then persists a finish and fans the change out. */
	private DuelRoom mutate(String code, Predicate<DuelRoom> change) {
		for (int attempt = 0; attempt < 8; attempt++) {
			DuelRoom room = find(code);
			long version = room.version;
			DuelPhase before = room.phase;
			if (!change.test(room)) {
				return room;
			}
			room.version = version + 1;
			if (store.replace(room, version, ttl(room, now()))) {
				if (room.phase == DuelPhase.FINISHED && before != DuelPhase.FINISHED) {
					persist(room);
				}
				fanout.changed(code);
				return room;
			}
		}
		throw DuelException.unavailable();
	}

	private void persist(DuelRoom room) {
		try {
			duels.save(room);
		}
		catch (RuntimeException e) {
			log.warn("Duel {} finished but not saved: {}", room.code, e.toString());
		}
	}

	private Duration ttl(DuelRoom room, long now) {
		if (room.phase.over()) {
			return AFTER_END;
		}
		return Duration.ofMillis(Math.max(1000, room.expiresAt - now)).plus(AFTER_END);
	}

	private DuelRoom.Seat seat(long userId) {
		DuelResult.Named named = duels.named(userId).orElseThrow(DuelException::notFound);
		return new DuelRoom.Seat(userId, named.name(), named.alias());
	}

	/**
	 * {@code settings.questions()} questions of the level-test pool (published in both languages, with a quiz, never
	 * hidden or scheduled), FREE access only so a duel never shows paid content. Topic / level narrow the pool; too few
	 * for the level = any level of the topic.
	 */
	List<DuelRoom.Slot> pickQuestions(String topic, String level) {
		List<QuizQuestion> pool = content.quizQuestions(clock.instant())
			.stream()
			.filter(q -> q.access() == Access.FREE)
			.filter(q -> topic == null || topic.equals(q.topic()))
			.toList();
		List<QuizQuestion> byLevel = level == null ? pool
				: pool.stream().filter(q -> level.equals(q.level())).toList();
		List<QuizQuestion> chosen = new ArrayList<>(byLevel.size() >= settings.questions() ? byLevel : pool);
		if (chosen.size() < settings.questions()) {
			throw new DuelException(DuelException.NO_QUESTIONS, 409, "Not enough free quiz questions for this choice");
		}
		Collections.shuffle(chosen, random);
		return chosen.subList(0, settings.questions()).stream().map(q -> {
			List<Integer> order = new ArrayList<>(List.of(0, 1, 2, 3));
			Collections.shuffle(order, random);
			return new DuelRoom.Slot(q.slug(), q.topic(), q.answer(), order);
		}).toList();
	}

	private static String normalizeLevel(String level) {
		if (level == null || level.isBlank() || level.equals("any")) {
			return null;
		}
		if (!LEVELS.contains(level)) {
			throw new InvalidInputException("level must be junior, mid or senior");
		}
		return level;
	}

	private static String normalizeTopic(String topic) {
		if (topic == null || topic.isBlank() || topic.equals("any")) {
			return null;
		}
		if (!topic.matches("[a-z0-9-]{1,64}")) {
			throw new InvalidInputException("Unknown topic");
		}
		return topic;
	}

	public static boolean validCode(String code) {
		return code != null && code.length() == CODE_LENGTH && code.chars()
			.allMatch(c -> new String(CODE_ALPHABET).indexOf(c) >= 0);
	}

	private String newCode() {
		char[] out = new char[CODE_LENGTH];
		for (int i = 0; i < CODE_LENGTH; i++) {
			out[i] = CODE_ALPHABET[random.nextInt(CODE_ALPHABET.length)];
		}
		return new String(out);
	}

	private long now() {
		return clock.millis();
	}

}
