package com.vinhnq.api.leveltest.application;

import com.vinhnq.api.activation.application.FunnelService;
import com.vinhnq.api.activation.domain.FunnelEvent;
import com.vinhnq.api.content.application.ContentStatusService;
import com.vinhnq.api.content.domain.Access;
import com.vinhnq.api.content.domain.FreeQuestion;
import com.vinhnq.api.content.domain.QuizQuestion;
import com.vinhnq.api.leveltest.domain.LevelTest.Attempt;
import com.vinhnq.api.leveltest.domain.LevelTest.Candidate;
import com.vinhnq.api.leveltest.domain.LevelTest.Drawn;
import com.vinhnq.api.leveltest.domain.LevelTest.Grade;
import com.vinhnq.api.leveltest.domain.LevelTest.Item;
import com.vinhnq.api.leveltest.domain.LevelTest.Missed;
import com.vinhnq.api.leveltest.domain.LevelTest.Report;
import com.vinhnq.api.leveltest.domain.LevelTest.Shared;
import com.vinhnq.api.leveltest.domain.LevelTest.Started;
import com.vinhnq.api.leveltest.domain.LevelTest.Suggestion;
import com.vinhnq.api.leveltest.domain.LevelTestArea;
import com.vinhnq.api.leveltest.domain.LevelTestRateLimitedException;
import com.vinhnq.api.leveltest.domain.LevelTestRules;
import com.vinhnq.api.leveltest.persistence.LevelTestRepository;
import com.vinhnq.api.shared.config.InternalProperties;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.domain.SecretToken;
import com.vinhnq.api.user.application.UserService;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Random;
import java.util.Set;
import java.util.stream.Collectors;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The free "Java backend level test" (lead magnet, 09/12/2026): anyone, no sign-up, draws 15 quiz questions
 * ({@link LevelTestRules}), answers them in the browser and is graded here: right options never leave the API before
 * grading. A guest is known by an opaque token in an httpOnly cookie; signing up or in claims the attempt, which
 * unlocks the full gap report. Funnel events: started, finished, shared, claimed.
 */
@Slf4j
@Service
public class LevelTestService {

	/** Guests seen from one address and day count at most this many times per funnel event. */
	static final int FUNNEL_GUEST_CAP = 20;

	static final int PURGE_BATCH = 500;

	private static final String ID_ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

	private static final int ID_LENGTH = 12;

	private static final int SUGGESTIONS_PER_AREA = 3;

	private static final int SUGGESTION_AREAS = 2;

	private static final SecureRandom RANDOM = new SecureRandom();

	private final LevelTestRepository attempts;

	private final ContentStatusService content;

	private final FunnelService funnel;

	private final UserService users;

	private final byte[] hashKey;

	LevelTestService(LevelTestRepository attempts, ContentStatusService content, FunnelService funnel,
			UserService users, InternalProperties internal) {
		this.attempts = attempts;
		this.content = content;
		this.funnel = funnel;
		this.users = users;
		String secret = internal.enabled() ? internal.contentToken() : "steelreed-level-test";
		this.hashKey = ("level-test:" + secret).getBytes(StandardCharsets.UTF_8);
	}

	/** Who is asking: a signed-in member ({@code userId}) or a guest, with the address used for limits and funnel. */
	public record Caller(Long userId, String ip, String userAgent) {
	}

	/**
	 * Draws a new attempt. @throws LevelTestRateLimitedException past {@link LevelTestRules#MAX_STARTS_PER_HOUR} from
	 * this address; ConflictException when the catalog has no graded question yet
	 */
	@Transactional
	public Started start(Caller caller, String lang, Instant now) {
		String ipHash = hash(caller.ip());
		if (attempts.countStartedSince(ipHash, now.minus(LevelTestRules.RATE_WINDOW)) >= LevelTestRules.MAX_STARTS_PER_HOUR) {
			throw new LevelTestRateLimitedException(LevelTestRules.MAX_STARTS_PER_HOUR);
		}
		List<Candidate> pool = content.quizQuestions(now)
			.stream()
			.map(q -> new Candidate(q.slug(), q.topic(), q.level(), q.answer(), q.access() == Access.FREE))
			.toList();
		List<Drawn> drawn = LevelTestRules.draw(pool, RANDOM);
		if (drawn.isEmpty()) {
			throw new ConflictException("The level test has no questions yet");
		}
		SecretToken token = SecretToken.generate();
		long id = attempts.insert(newPublicId(), token.hash(), caller.userId(), lang, ipHash, drawn, now);
		record(caller, FunnelEvent.LEVEL_TEST_STARTED, caller.userId() == null ? "guest" : "member");
		return new Started(attempts.findById(id).orElseThrow(), token.value());
	}

	/**
	 * The attempt of this browser (cookie token), else the signed-in member's newest one, as the caller may see it.
	 */
	@Transactional(readOnly = true)
	public Optional<Report> current(String token, Long userId, Instant now) {
		return locate(token, userId).map(a -> report(a, userId, now));
	}

	/** Questions of an attempt still in progress (slugs only): the web app shows their quiz text. */
	@Transactional(readOnly = true)
	public List<Item> openItems(String publicId) {
		Attempt attempt = attempts.findByPublicId(publicId)
			.filter(a -> !a.finished())
			.orElseThrow(() -> new NotFoundException("No level test in progress " + publicId));
		return attempt.items();
	}

	/**
	 * Grades this browser's attempt. {@code picks}: slug → option 0-3 (missing or null = skipped). A second finish
	 * returns the stored grade unchanged.
	 */
	@Transactional
	public Report finish(String token, Caller caller, Map<String, Integer> picks, int seconds, Instant now) {
		Attempt attempt = byToken(token);
		if (attempt.finished()) {
			return report(attempt, caller.userId(), now);
		}
		List<Item> graded = attempt.items().stream().map(item -> {
			Integer pick = picks.get(item.slug());
			Integer valid = pick != null && pick >= 0 && pick <= 3 ? pick : null;
			return new Item(item.position(), item.slug(), item.topic(), item.area(), item.level(), item.answer(), valid,
					valid != null && valid == item.answer());
		}).toList();
		Grade grade = LevelTestRules.grade(graded);
		int elapsed = Math.clamp(seconds, 0, 24 * 3600);
		if (attempts.finish(attempt.id(), graded, elapsed, grade.correct(), grade.score(), grade.level(), now)) {
			Long owner = attempt.userId();
			record(new Caller(owner, caller.ip(), caller.userAgent()), FunnelEvent.LEVEL_TEST_FINISHED,
					grade.level().key());
		}
		return report(attempts.findById(attempt.id()).orElseThrow(), caller.userId(), now);
	}

	/**
	 * The signed-in member takes this browser's guest attempt: the full report unlocks. Their own attempt again is a
	 * no-op; someone else's is "not found" (the token is not theirs to use).
	 */
	@Transactional
	public Report claim(String token, long userId, Instant now) {
		Attempt attempt = byToken(token);
		if (attempt.userId() != null && attempt.userId() != userId) {
			throw new NotFoundException("No level test to claim");
		}
		if (attempt.userId() == null && attempts.claim(attempt.id(), userId, now)) {
			boolean isNew = users.findById(userId)
				.map(u -> u.createdAt() != null && !u.createdAt().isBefore(attempt.startedAt()))
				.orElse(false);
			funnel.record(userId, FunnelEvent.LEVEL_TEST_CLAIMED, isNew ? "new" : "existing", now);
		}
		return report(attempts.findById(attempt.id()).orElseThrow(), userId, now);
	}

	/** Marks this browser's finished attempt as shared (first time counts in the funnel); returns its public id. */
	@Transactional
	public String share(String token, Caller caller, Instant now) {
		Attempt attempt = byToken(token);
		if (!attempt.finished()) {
			throw new ConflictException("Finish the level test before sharing it");
		}
		if (attempts.markShared(attempt.id(), now)) {
			record(new Caller(attempt.userId(), caller.ip(), caller.userAgent()), FunnelEvent.LEVEL_TEST_SHARED,
					attempt.userId() == null ? "guest" : "member");
		}
		return attempt.publicId();
	}

	/** The share page: level and score of a finished attempt, nothing else. */
	@Transactional(readOnly = true)
	public Optional<Shared> shared(String publicId) {
		return attempts.findByPublicId(publicId)
			.filter(Attempt::finished)
			.map(a -> new Shared(a.publicId(), a.lang(), a.level(), a.correct(), a.total(), a.score(), a.finishedAt()));
	}

	/** Deletes unclaimed guest attempts older than {@link LevelTestRules#GUEST_RETENTION}, in batches. */
	@Transactional
	public int purge(Instant now) {
		Instant before = now.minus(LevelTestRules.GUEST_RETENTION);
		int total = 0;
		int deleted;
		do {
			deleted = attempts.purgeGuests(before, PURGE_BATCH);
			total += deleted;
		}
		while (deleted == PURGE_BATCH);
		return total;
	}

	// --- report ----------------------------------------------------------------------------------------------

	private Report report(Attempt attempt, Long userId, Instant now) {
		boolean mine = userId != null && attempt.userId() != null && attempt.userId().longValue() == userId;
		boolean claimable = userId != null && attempt.userId() == null;
		if (!attempt.finished()) {
			return new Report(attempt, null, mine, claimable, List.of(), List.of());
		}
		Grade grade = LevelTestRules.grade(attempt.items());
		if (!mine) {
			return new Report(attempt, grade, false, claimable, List.of(), List.of());
		}
		return new Report(attempt, grade, true, false, missed(attempt), suggestions(attempt, grade, now));
	}

	private List<Missed> missed(Attempt attempt) {
		List<Missed> missed = new ArrayList<>();
		for (Item item : attempt.items()) {
			if (Boolean.TRUE.equals(item.correct())) {
				continue;
			}
			Optional<FreeQuestion> question = content.question(item.slug());
			missed.add(new Missed(item.slug(), item.topic(), item.area(), item.level(),
					question.map(FreeQuestion::titleVi).orElse(item.slug()),
					question.map(FreeQuestion::titleEn).orElse(item.slug()), item.pick() == null));
		}
		return missed;
	}

	/**
	 * Up to three questions in each of the two weakest areas, at the levels worth studying next, not already asked;
	 * free ones first. Stable for an attempt (seeded by its id), so reloading the report shows the same list.
	 */
	private List<Suggestion> suggestions(Attempt attempt, Grade grade, Instant now) {
		List<LevelTestArea> weak = grade.weakToStrong().stream().limit(SUGGESTION_AREAS).map(a -> a.area()).toList();
		if (weak.isEmpty()) {
			return List.of();
		}
		Set<String> asked = attempt.items().stream().map(Item::slug).collect(Collectors.toCollection(HashSet::new));
		List<String> levels = LevelTestRules.nextLevels(grade.level());
		List<QuizQuestion> pool = new ArrayList<>(content.quizQuestions(now));
		Collections.shuffle(pool, new Random(attempt.id()));
		pool.sort(Comparator.comparing((QuizQuestion q) -> q.access() != Access.FREE)
			.thenComparingInt(q -> levels.indexOf(q.level())));
		Map<LevelTestArea, List<QuizQuestion>> byArea = pool.stream()
			.filter(q -> !asked.contains(q.slug()) && levels.contains(q.level()))
			.filter(q -> LevelTestArea.ofTopic(q.topic()).filter(weak::contains).isPresent())
			.collect(Collectors.groupingBy(q -> LevelTestArea.ofTopic(q.topic()).orElseThrow()));
		List<Suggestion> next = new ArrayList<>();
		for (LevelTestArea area : weak) {
			byArea.getOrDefault(area, List.of())
				.stream()
				.limit(SUGGESTIONS_PER_AREA)
				.map(q -> new Suggestion(q.slug(), q.topic(), area, q.level(), q.titleVi(), q.titleEn(),
						q.access() == Access.FREE))
				.forEach(next::add);
		}
		return next;
	}

	// --- helpers ---------------------------------------------------------------------------------------------

	private Optional<Attempt> locate(String token, Long userId) {
		Optional<Attempt> byCookie = SecretToken.isWellFormed(token)
				? attempts.findByToken(new SecretToken(token).hash()) : Optional.empty();
		if (byCookie.isPresent() || userId == null) {
			return byCookie;
		}
		return attempts.latestOfUser(userId);
	}

	private Attempt byToken(String token) {
		if (!SecretToken.isWellFormed(token)) {
			throw new NotFoundException("No level test in this browser");
		}
		return attempts.findByToken(new SecretToken(token).hash())
			.orElseThrow(() -> new NotFoundException("No level test in this browser"));
	}

	private void record(Caller caller, FunnelEvent event, String detail) {
		try {
			if (caller.userId() != null) {
				funnel.record(caller.userId(), event, detail);
			}
			else {
				funnel.recordGuest(caller.ip(), caller.userAgent() == null ? "" : caller.userAgent(), event, detail,
						FUNNEL_GUEST_CAP);
			}
		}
		catch (RuntimeException ex) {
			// Counting is secondary: a lost funnel row never fails the test itself.
			log.warn("level test funnel event {} not recorded", event.key(), ex);
		}
	}

	private static String newPublicId() {
		StringBuilder id = new StringBuilder(ID_LENGTH);
		for (int i = 0; i < ID_LENGTH; i++) {
			id.append(ID_ALPHABET.charAt(RANDOM.nextInt(ID_ALPHABET.length())));
		}
		return id.toString();
	}

	/** Keyed hash of the address (32 hex chars): the raw IP is never stored. */
	private String hash(String ip) {
		try {
			Mac mac = Mac.getInstance("HmacSHA256");
			mac.init(new SecretKeySpec(hashKey, "HmacSHA256"));
			return HexFormat.of().formatHex(mac.doFinal(String.valueOf(ip).getBytes(StandardCharsets.UTF_8)), 0, 16);
		}
		catch (GeneralSecurityException ex) {
			throw new IllegalStateException(ex);
		}
	}

}
