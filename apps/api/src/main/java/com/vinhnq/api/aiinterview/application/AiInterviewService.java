package com.vinhnq.api.aiinterview.application;

import com.vinhnq.api.aiinterview.domain.AiInterviewException;
import com.vinhnq.api.aiinterview.domain.AiSession;
import com.vinhnq.api.aiinterview.domain.AiReader;
import com.vinhnq.api.aiinterview.domain.AiTier;
import com.vinhnq.api.aiinterview.domain.Grade;
import com.vinhnq.api.aiinterview.domain.GradingPrompt;
import com.vinhnq.api.aiinterview.domain.ModelReply;
import com.vinhnq.api.aiinterview.persistence.AiInterviewRepository;
import com.vinhnq.api.aiinterview.persistence.AiUsageRepository;
import com.vinhnq.api.aiinterview.persistence.GradeJson;
import com.vinhnq.api.content.application.ContentReferences;
import com.vinhnq.api.content.application.ContentStatusService;
import com.vinhnq.api.content.domain.Access;
import com.vinhnq.api.content.domain.StudyQuestion;
import com.vinhnq.api.pro.application.EntitlementService;
import com.vinhnq.api.pro.domain.ProStatus;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Random;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * "Phỏng vấn thử với AI chấm". A session holds 2 (Free) or 5 questions picked from the published interview questions
 * the member may read (Free: free access only; never hidden or scheduled ones) that have a reference answer in the
 * member's language. Each answer is graded by Claude against that reference; the member may answer the follow-up
 * question once (Pro and Max; Free members see it with an upsell).
 * <p>
 * Quota: graded answers per Vietnam day ({@code app.ai.answers-per-day}; follow-up answers count), counted from the
 * call log's OK rows, so a refusal or a failed call never costs the member anything. Guards before every call, in one
 * short transaction holding the member's rate row lock: key set, not paused (kill switch, the day's or the month's
 * cost at its budget), one call per {@code min-seconds-between-calls}, quota left. The Claude call runs outside any
 * transaction; a second short transaction records its usage and cost (always, even on a refusal) and saves the grade.
 */
@Service
@Slf4j
public class AiInterviewService {

	public static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

	private static final int HISTORY = 30;

	private final AiInterviewRepository sessions;

	private final AiUsageRepository usage;

	private final ContentStatusService content;

	private final ContentReferences references;

	private final EntitlementService entitlements;

	private final GradingModel model;

	private final AiProperties props;

	private final Clock clock;

	private final TransactionTemplate tx;

	private final Random random = new Random();

	AiInterviewService(AiInterviewRepository sessions, AiUsageRepository usage, ContentStatusService content,
			ContentReferences references, EntitlementService entitlements, GradingModel model, AiProperties props,
			Clock clock, PlatformTransactionManager transactions) {
		this.sessions = sessions;
		this.usage = usage;
		this.content = content;
		this.references = references;
		this.entitlements = entitlements;
		this.model = model;
		this.props = props;
		this.clock = clock;
		this.tx = new TransactionTemplate(transactions);
	}

	/** What the start screen shows: may the member start, and how many sessions are left today. */
	public record Status(boolean configured, boolean paused, AiTier tier, int answersUsed, int answersLimit,
			int questions, int maxAnswerChars) {
	}

	public record HistoryRow(AiSession session, int questions, int answered, double average) {
	}

	public Status status(long userId) {
		AiTier tier = tier(userId);
		return tx.execute(t -> new Status(model.configured(), pausedNow(), tier,
				usage.gradedOn(userId, today()), props.answersPerDay(tier), props.questions(tier),
				props.maxAnswerChars()));
	}

	/** @param level junior | mid | senior or null (any) @param topic a topic id ({@code transactions}) or null */
	public AiSession start(long userId, String lang, String level, String topic) {
		String language = "en".equals(lang) ? "en" : "vi";
		if (level != null && !level.matches("junior|mid|senior")) {
			throw new InvalidInputException("level is junior, mid or senior");
		}
		if (topic != null && !topic.matches("[a-z0-9-]{1,64}")) {
			throw new InvalidInputException("Bad topic");
		}
		AiReader reader = reader(userId);
		AiTier tier = reader.tier();
		Instant now = clock.instant();
		List<StudyQuestion> picked = pick(reader, language, level, topic, props.questions(tier));
		if (picked.isEmpty()) {
			throw new InvalidInputException("No questions match this level and topic yet");
		}
		UUID publicId = UUID.randomUUID();
		tx.executeWithoutResult(t -> {
			guardAvailable();
			int limit = props.answersPerDay(tier);
			if (usage.gradedOn(userId, today()) >= limit) {
				throw AiInterviewException.quota(limit);
			}
			long id = sessions.createSession(publicId, userId, language, level, topic, tier, now);
			for (int i = 0; i < picked.size(); i++) {
				StudyQuestion q = picked.get(i);
				sessions.addItem(id, i, q.slug(), q.topic(), "en".equals(language) ? q.titleEn() : q.titleVi());
			}
		});
		return get(userId, publicId);
	}

	/**
	 * "Thử AI chấm câu này" on a question page: grades one answer to {@code slug} outside a picked session, under the
	 * same guards, quota and refusal rules, recorded as a one-question session (finished once graded) so history and
	 * the admin tables read it like any other. A still-unanswered one-question session of the same question (a refused
	 * or failed try) is reused instead of piling up empty sessions. Free members may only grade free questions (403
	 * {@code pro_required}); hidden, scheduled or unknown questions and ones without a reference answer in {@code lang}
	 * are 404, before anything is created or sent.
	 */
	public AiSession gradeQuestion(long userId, String lang, String slug, String text) {
		String language = "en".equals(lang) ? "en" : "vi";
		String answer = checkedAnswer(text);
		StudyQuestion question = content.studyQuestions(clock.instant())
			.stream()
			.filter(q -> q.slug().equals(slug))
			.findFirst()
			.orElseThrow(() -> new NotFoundException("No such question"));
		AiReader reader = reader(userId);
		AiTier tier = reader.tier();
		if (!reader.reads(question.access())) {
			throw question.access() == Access.MAX && tier.readsPaidQuestions() ? AiInterviewException.questionNeedsMax()
					: AiInterviewException.questionNeedsPro();
		}
		if (references.reference(slug, language).isEmpty()) {
			throw new NotFoundException("This question has no reference answer yet");
		}
		String level = question.level() != null && question.level().matches("junior|mid|senior") ? question.level()
				: null;
		UUID publicId = tx.execute(t -> {
			guardAvailable();
			int limit = props.answersPerDay(tier);
			if (usage.gradedOn(userId, today()) >= limit) {
				throw AiInterviewException.quota(limit);
			}
			return sessions.openSingle(userId, slug, language).orElseGet(() -> {
				UUID created = UUID.randomUUID();
				long id = sessions.createSession(created, userId, language, level, question.topic(), tier,
						clock.instant());
				sessions.addItem(id, 0, slug, question.topic(),
						"en".equals(language) ? question.titleEn() : question.titleVi());
				return created;
			});
		});
		AiSession session = get(userId, publicId);
		grade(userId, session, requireItem(session, 0), GradingPrompt.Mode.ANSWER, answer);
		tx.executeWithoutResult(t -> sessions.finish(session.id(), clock.instant()));
		return get(userId, publicId);
	}

	public AiSession get(long userId, UUID publicId) {
		return tx.execute(t -> sessions.find(userId, publicId))
			.orElseThrow(() -> new NotFoundException("No such session"));
	}

	public AiSession.Item answer(long userId, UUID publicId, int position, String text) {
		AiSession session = get(userId, publicId);
		AiSession.Item item = requireItem(session, position);
		if (item.answered()) {
			throw new ConflictException("This question is already answered");
		}
		String answer = checkedAnswer(text);
		grade(userId, session, item, GradingPrompt.Mode.ANSWER, answer);
		return get(userId, publicId).item(position);
	}

	public AiSession.Item followUp(long userId, UUID publicId, int position, String text) {
		AiSession session = get(userId, publicId);
		AiSession.Item item = requireItem(session, position);
		if (!item.answered() || item.grade().followUp().isBlank()) {
			throw new ConflictException("Answer the question first");
		}
		if (item.followAnswer() != null) {
			throw new ConflictException("The follow-up is already answered");
		}
		if (!tier(userId).answersFollowUps()) {
			throw AiInterviewException.followUpNeedsPro();
		}
		String answer = checkedAnswer(text);
		grade(userId, session, item, GradingPrompt.Mode.FOLLOW_UP, answer);
		return get(userId, publicId).item(position);
	}

	public AiSession finish(long userId, UUID publicId) {
		AiSession session = get(userId, publicId);
		tx.executeWithoutResult(t -> sessions.finish(session.id(), clock.instant()));
		return get(userId, publicId);
	}

	public List<HistoryRow> history(long userId) {
		return tx.execute(t -> {
			List<AiSession> rows = sessions.history(userId, HISTORY);
			Map<Long, int[]> scores = sessions.scores(rows.stream().map(AiSession::id).toList());
			return rows.stream().map(s -> {
				int[] sc = scores.getOrDefault(s.id(), new int[] { 0, 0, 0 });
				return new HistoryRow(s, sc[0], sc[1], sc[1] == 0 ? 0 : (double) sc[2] / sc[1]);
			}).toList();
		});
	}

	public void delete(long userId, UUID publicId) {
		if (!Boolean.TRUE.equals(tx.execute(t -> sessions.delete(userId, publicId, clock.instant())))) {
			throw new NotFoundException("No such session");
		}
	}

	// --- grading -------------------------------------------------------------------------------------------------

	private Grade grade(long userId, AiSession session, AiSession.Item item, GradingPrompt.Mode mode, String answer) {
		// Postgres keeps microseconds: the hold below is compared with what was stored.
		Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
		Instant heldUntil = now.plus(props.timeout());
		// The tier of today, not the session's: a member who just bought Pro gets Pro's quota at once.
		AiTier tierNow = tier(userId);
		tx.executeWithoutResult(t -> {
			Instant last = usage.lockRate(userId);
			guardAvailable();
			if (last.plusSeconds(props.minSecondsBetweenCalls()).isAfter(now)) {
				throw AiInterviewException.rateLimited();
			}
			int limit = props.answersPerDay(tierNow);
			if (usage.gradedOn(userId, today()) >= limit) {
				throw AiInterviewException.quota(limit);
			}
			// Held until the call ends (or its timeout, after a crash): one call at a time per member.
			usage.touchRate(userId, heldUntil);
		});
		try {
			return callAndSave(userId, session, item, mode, answer, tierNow);
		}
		finally {
			tx.executeWithoutResult(t -> usage.releaseRate(userId, heldUntil, now));
		}
	}

	private Grade callAndSave(long userId, AiSession session, AiSession.Item item, GradingPrompt.Mode mode, String answer,
			AiTier tierNow) {
		String reference = references.reference(item.slug(), session.lang())
			.orElseThrow(() -> new NotFoundException("This question has no reference answer yet"));
		String effort = mode == GradingPrompt.Mode.ANSWER ? props.effort() : props.followUpEffort();
		ModelReply reply = model.grade(new GradingPrompt.Request(mode, session.lang(), session.level(), item.title(),
				mode == GradingPrompt.Mode.FOLLOW_UP ? item.grade().followUp() : null, reference, answer), effort);
		Optional<Grade> parsed = reply.outcome() == ModelReply.Outcome.OK ? GradeJson.parseReply(reply.json())
				: Optional.empty();
		ModelReply.Outcome outcome = reply.outcome() == ModelReply.Outcome.OK && parsed.isEmpty()
				? ModelReply.Outcome.INVALID : reply.outcome();
		BigDecimal cost = reply.usage().cost(props.prices());
		boolean saved = Boolean.TRUE.equals(tx.execute(t -> {
			usage.record(userId, reply.model() == null ? props.model() : reply.model(),
					mode == GradingPrompt.Mode.ANSWER ? "ANSWER" : "FOLLOW", outcome.name(), reply.usage(), cost,
					reply.refusalCategory(), today(), clock.instant(),
					new AiUsageRepository.CallRef(session.id(), item.position(), tierNow.name()));
			if (outcome != ModelReply.Outcome.OK) {
				return false;
			}
			Grade grade = mode == GradingPrompt.Mode.ANSWER ? parsed.get() : withoutFollowUp(parsed.get());
			return mode == GradingPrompt.Mode.ANSWER
					? sessions.saveAnswer(session.id(), item.position(), answer, grade, clock.instant())
					: sessions.saveFollow(session.id(), item.position(), answer, grade);
		}));
		switch (outcome) {
			case OK -> {
				if (!saved) {
					throw new ConflictException("This answer was already graded");
				}
				return parsed.get();
			}
			case REFUSED -> {
				log.info("AI grading refused (category {})", reply.refusalCategory());
				throw AiInterviewException.refused();
			}
			default -> {
				log.warn("AI grading failed: {}", outcome);
				throw AiInterviewException.failed();
			}
		}
	}

	private static Grade withoutFollowUp(Grade g) {
		return new Grade(g.score(), g.passed(), g.covered(), g.missing(), g.mistakes(), g.betterAnswer(), "");
	}

	private void guardAvailable() {
		if (!model.configured()) {
			throw AiInterviewException.notConfigured();
		}
		if (pausedNow()) {
			throw AiInterviewException.paused();
		}
	}

	/** Kill switch on, or today's or this month's recorded cost reached its budget. */
	boolean pausedNow() {
		return usage.paused() || usage.dayCost(today()).compareTo(props.dailyBudgetUsd()) >= 0
				|| usage.monthCost(month()).compareTo(props.monthlyBudgetUsd()) >= 0;
	}

	private String checkedAnswer(String text) {
		String answer = text == null ? "" : text.strip();
		if (answer.length() < 2) {
			throw new InvalidInputException("Type an answer first");
		}
		if (answer.length() > props.maxAnswerChars()) {
			throw new InvalidInputException("An answer is at most " + props.maxAnswerChars() + " characters");
		}
		return answer;
	}

	private static AiSession.Item requireItem(AiSession session, int position) {
		AiSession.Item item = session.item(position);
		if (item == null) {
			throw new NotFoundException("No such question in this session");
		}
		return item;
	}

	private AiTier tier(long userId) {
		return reader(userId).tier();
	}

	private AiReader reader(long userId) {
		ProStatus status = entitlements.status(userId);
		return new AiReader(AiTier.of(status.bypass(), status.max(), status.isPro()), status.maxQuestions());
	}

	/**
	 * Random questions of the level (others of the topic fill up when too few), only ones the tier may read and that
	 * have a reference answer in {@code lang}.
	 */
	List<StudyQuestion> pick(AiReader reader, String lang, String level, String topic, int count) {
		Set<String> withReference = references.hashes()
			.keySet()
			.stream()
			.filter(k -> k.endsWith(":" + lang))
			.map(k -> k.substring(0, k.length() - lang.length() - 1))
			.collect(Collectors.toSet());
		List<StudyQuestion> pool = new ArrayList<>(content.studyQuestions(clock.instant())
			.stream()
			.filter(q -> reader.reads(q.access()))
			.filter(q -> topic == null || topic.equals(q.topic()))
			.filter(q -> withReference.contains(q.slug()))
			.toList());
		Collections.shuffle(pool, random);
		if (level != null) {
			pool.sort(Comparator.comparingInt(q -> level.equals(q.level()) ? 0 : 1));
		}
		return pool.stream().limit(count).toList();
	}

	private LocalDate today() {
		return LocalDate.now(clock.withZone(ZONE));
	}

	private LocalDate month() {
		return today().withDayOfMonth(1);
	}

}
