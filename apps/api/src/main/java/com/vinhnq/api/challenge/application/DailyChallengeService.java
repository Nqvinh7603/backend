package com.vinhnq.api.challenge.application;

import com.vinhnq.api.activation.application.FunnelService;
import com.vinhnq.api.activation.domain.FunnelEvent;
import com.vinhnq.api.challenge.domain.Challenge;
import com.vinhnq.api.challenge.domain.ChallengeKind;
import com.vinhnq.api.challenge.domain.ChallengeRules;
import com.vinhnq.api.challenge.persistence.ChallengeRepository;
import com.vinhnq.api.coderun.application.ExerciseCatalog;
import com.vinhnq.api.coderun.domain.Exercise;
import com.vinhnq.api.coderun.domain.ExerciseRunGraded;
import com.vinhnq.api.content.application.ContentStatusService;
import com.vinhnq.api.content.domain.FreeQuestion;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.shared.security.Impersonation;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * The daily challenge: one FREE item per Vietnam day for everyone (rules in {@link ChallengeRules}), each member's
 * attempt, streak and weekly score. Pro content never enters the pool: questions come from
 * {@link ContentStatusService#freeQuestions} (effective access free), exercises must be {@code access=free}.
 * Nothing is recorded while the owner impersonates a member.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class DailyChallengeService {

	public static final String RANKING_CACHE = "challenge-ranking";

	public static final int TOP = 20;

	public static final int PREVIOUS_TOP = 3;

	private static final int STREAK_WINDOW = 400;

	private final ChallengeRepository challenges;

	private final ContentStatusService content;

	private final ExerciseCatalog exercises;

	private final FunnelService funnel;

	/** Today's challenge, chosen and stored on first request; empty only when both pools are empty. */
	@Transactional
	public Optional<Challenge.Today> today(Instant now) {
		LocalDate day = ChallengeRules.day(now);
		return challenges.find(day).or(() -> choose(day, now)).map(stored -> describe(stored, day));
	}

	/** Free quiz questions for {@code day}: junior ones on weekends when there are any. */
	public List<String> quizPool(LocalDate day, Instant now) {
		List<FreeQuestion> free = content.freeQuestions(now);
		if (ChallengeRules.isWeekend(day)) {
			List<String> easy = free.stream().filter(q -> "junior".equals(q.level())).map(FreeQuestion::slug).toList();
			if (!easy.isEmpty()) {
				return easy;
			}
		}
		return free.stream().map(FreeQuestion::slug).toList();
	}

	/** Free, short "fix the AI's code" exercises, by slug. */
	public List<String> codePool() {
		return exercises.all()
			.stream()
			.filter(e -> e.meta().kind() == Exercise.Kind.FIX_AI && e.meta().access() == Exercise.Access.FREE
					&& e.meta().minutes() <= ChallengeRules.MAX_CODE_MINUTES)
			.map(Exercise::slug)
			.sorted(Comparator.naturalOrder())
			.toList();
	}

	private Optional<ChallengeRepository.Stored> choose(LocalDate day, Instant now) {
		ChallengeKind kind = ChallengeRules.kindFor(day);
		List<String> pool = pool(kind, day, now);
		if (pool.isEmpty()) {
			// Catalog not pushed yet (fresh database) or no free exercise: fall back to the other kind.
			kind = kind == ChallengeKind.QUIZ ? ChallengeKind.CODE : ChallengeKind.QUIZ;
			pool = pool(kind, day, now);
		}
		if (pool.isEmpty()) {
			return Optional.empty();
		}
		String item = ChallengeRules.pick(day, pool,
				challenges.usedBetween(kind, day.minusDays(ChallengeRules.NO_REPEAT_DAYS), day));
		challenges.insertIfAbsent(day, kind, item);
		return challenges.find(day);
	}

	private List<String> pool(ChallengeKind kind, LocalDate day, Instant now) {
		return kind == ChallengeKind.QUIZ ? quizPool(day, now) : codePool();
	}

	private Challenge.Today describe(ChallengeRepository.Stored stored, LocalDate day) {
		String topic = null;
		String titleVi = stored.item();
		String titleEn = stored.item();
		if (stored.kind() == ChallengeKind.QUIZ) {
			Optional<FreeQuestion> question = content.question(stored.item());
			if (question.isPresent()) {
				topic = question.get().topic();
				titleVi = question.get().titleVi();
				titleEn = question.get().titleEn();
			}
		}
		else {
			Optional<Exercise> exercise = exercises.find(stored.item());
			if (exercise.isPresent()) {
				titleVi = exercise.get().title("vi");
				titleEn = exercise.get().title("en");
			}
		}
		return new Challenge.Today(day, stored.kind(), stored.item(), topic, titleVi, titleEn,
				ChallengeRules.isWeekend(day), ChallengeRules.kindFor(day.plusDays(1)), ChallengeRules.endOf(day));
	}

	@Transactional(readOnly = true)
	public Challenge.Status status(long userId, Instant now) {
		LocalDate day = ChallengeRules.day(now);
		Optional<ChallengeRepository.Done> done = challenges.done(userId, day);
		int streak = ChallengeRules.streak(challenges.doneDays(userId, day, STREAK_WINDOW), day);
		LocalDate monday = ChallengeRules.weekStart(day);
		return new Challenge.Status(day, done.isPresent(), done.map(ChallengeRepository.Done::correct).orElse(false),
				done.map(ChallengeRepository.Done::firstCorrect).orElse(false), streak,
				challenges.standing(userId, monday, monday.plusDays(6)));
	}

	/** The member answered today's quiz (graded in the browser: free quiz answers are public anyway). */
	@Transactional
	public Challenge.Outcome answerQuiz(long userId, boolean correct, Instant now) {
		Challenge.Today today = today(now).orElseThrow(() -> new ConflictException("No challenge today"));
		if (today.kind() != ChallengeKind.QUIZ) {
			throw new ConflictException("Today's challenge is a code exercise");
		}
		return record(userId, today, correct, now);
	}

	/** A graded run: counts when it is a run of today's code exercise (accepted = the examples passed). */
	@Transactional(propagation = Propagation.REQUIRES_NEW)
	public Challenge.Outcome codeRun(ExerciseRunGraded run, Instant now) {
		Optional<Challenge.Today> today = today(now);
		if (today.isEmpty() || today.get().kind() != ChallengeKind.CODE || !today.get().item().equals(run.exercise())) {
			return new Challenge.Outcome(false, status(run.userId(), now));
		}
		return record(run.userId(), today.get(), run.accepted(), now);
	}

	private Challenge.Outcome record(long userId, Challenge.Today today, boolean correct, Instant now) {
		if (Impersonation.active()) {
			// The owner acting as this member: their clicks are not the member's challenge, streak or funnel.
			return new Challenge.Outcome(false, status(userId, now));
		}
		challenges.recordAttempt(userId, today.day(), today.kind(), correct, now);
		if (correct) {
			funnel.record(userId, FunnelEvent.CHALLENGE_DONE, today.kind().key(), now);
		}
		return new Challenge.Outcome(true, status(userId, now));
	}

	/** The week starting {@code monday}, top {@code limit} listed members. Cached briefly: guests read it too. */
	@Cacheable(cacheNames = RANKING_CACHE, key = "#monday.toString() + ':' + #limit")
	@Transactional(readOnly = true)
	public List<Challenge.RankingRow> ranking(LocalDate monday, int limit) {
		return challenges.ranking(monday, monday.plusDays(6), limit);
	}

	/** Admin: the last seven days' challenges with their completion counts, today first. */
	@Transactional
	public List<Challenge.Day> recentDays(Instant now) {
		today(now);
		LocalDate day = ChallengeRules.day(now);
		return challenges.days(day.minusDays(6), day);
	}

}
