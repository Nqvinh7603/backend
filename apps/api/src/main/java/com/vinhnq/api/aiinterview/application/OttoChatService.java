package com.vinhnq.api.aiinterview.application;

import com.vinhnq.api.aiinterview.domain.AiInterviewException;
import com.vinhnq.api.aiinterview.domain.AiReader;
import com.vinhnq.api.aiinterview.domain.AiTier;
import com.vinhnq.api.aiinterview.domain.ModelReply;
import com.vinhnq.api.aiinterview.domain.OttoPrompt;
import com.vinhnq.api.aiinterview.domain.SiteQuestion;
import com.vinhnq.api.aiinterview.persistence.AiUsageRepository;
import com.vinhnq.api.aiinterview.persistence.OttoMessageRepository;
import com.vinhnq.api.content.application.ContentReferences;
import com.vinhnq.api.content.domain.ReferenceHit;
import com.vinhnq.api.pro.application.EntitlementService;
import com.vinhnq.api.pro.domain.ProStatus;
import com.vinhnq.api.shared.domain.InvalidInputException;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Consumer;
import java.util.stream.Collectors;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * "Hỏi Otto": a short answer to a backend question, grounded only in SteelReed's reference answers (Claude Haiku 5.5).
 * <p>
 * {@link #prepare}: validates, then in one short transaction holding the member's rate row lock checks key set, not
 * paused (kill switch, the day's or month's AI cost at its budget, or chat's own share of the day spent), one message
 * per {@code min-seconds-between-calls}, quota left; then picks the sources by keyword search. A Free member only gets
 * excerpts of FREE questions: a paid question is passed by title and link only (locked), so paid text never reaches
 * the model. {@link #answer}: streams the reply (no transaction open), then records the call (always, billed even on a
 * refusal) and the exchange. Only OK replies count toward the quota; no source found = a fixed reply, no API call.
 */
@Service
@Slf4j
public class OttoChatService {

	private final AiUsageRepository usage;

	private final OttoMessageRepository messages;

	private final ContentReferences references;

	private final EntitlementService entitlements;

	private final OttoChatModel model;

	private final AiProperties ai;

	private final OttoProperties props;

	private final OttoSiteFacts facts;

	private final OttoConduct conduct;

	private final Clock clock;

	private final TransactionTemplate tx;

	OttoChatService(AiUsageRepository usage, OttoMessageRepository messages, ContentReferences references,
			EntitlementService entitlements, OttoChatModel model, AiProperties ai, OttoProperties props,
			OttoSiteFacts facts, OttoConduct conduct, Clock clock, PlatformTransactionManager transactions) {
		this.usage = usage;
		this.messages = messages;
		this.references = references;
		this.entitlements = entitlements;
		this.model = model;
		this.ai = ai;
		this.props = props;
		this.facts = facts;
		this.conduct = conduct;
		this.clock = clock;
		this.tx = new TransactionTemplate(transactions);
	}

	public record Status(boolean configured, boolean paused, AiTier tier, int used, int limit, int maxChars) {
	}

	/**
	 * A checked question, ready to stream. {@code shown}: the sources the chat lists under the answer (at most
	 * {@link #MAX_SHOWN}, each scoring at least {@link #MIN_SHOWN_SCORE}; none for a question about SteelReed itself,
	 * where matching interview questions are noise). The model still gets every source in {@code request}. {@code named}:
	 * the chat told the member that SteelReed can see who asked.
	 */
	public record Prepared(long userId, AiTier tier, OttoPrompt.Request request, List<OttoPrompt.Source> shown,
			Instant askedAt, Instant heldUntil, boolean named) {
	}

	/** At most this many sources are listed under an answer. */
	static final int MAX_SHOWN = 3;

	/**
	 * A source is listed only when its search score (3 × title coverage + body rank + title similarity, see
	 * ContentRepository#searchReferences) reaches this: a body-only match on a common word is not worth a link.
	 */
	static final double MIN_SHOWN_SCORE = 0.5;

	/** What the chat shows after the answer: the outcome and today's quota. */
	public record Result(ModelReply.Outcome outcome, boolean noSource, int used, int limit) {
	}

	public Status status(long userId) {
		AiTier tier = tier(userId);
		return tx.execute(t -> new Status(model.configured(), pausedNow(), tier, usage.chatsOn(userId, today()),
				props.messagesPerDay(tier), props.maxQuestionChars()));
	}

	public Prepared prepare(long userId, String lang, String text, List<OttoPrompt.Turn> history,
			boolean named) {
		String language = "en".equals(lang) ? "en" : "vi";
		String question = text == null ? "" : text.strip();
		if (question.length() < 2) {
			throw new InvalidInputException("Type a question first");
		}
		if (question.length() > props.maxQuestionChars()) {
			throw new InvalidInputException("A question is at most " + props.maxQuestionChars() + " characters");
		}
		conduct.check(userId, question);
		List<OttoPrompt.Turn> turns = OttoPrompt.history(history, props.historyTurns(), props.maxQuestionChars() * 3);
		AiReader reader = reader(userId);
		AiTier tier = reader.tier();
		// Postgres keeps microseconds: the hold below is compared with what was stored.
		Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
		Instant heldUntil = now.plus(props.timeout());
		tx.executeWithoutResult(t -> {
			Instant last = usage.lockChatRate(userId);
			if (!model.configured()) {
				throw AiInterviewException.notConfigured();
			}
			if (pausedNow()) {
				throw AiInterviewException.paused();
			}
			if (last.plusSeconds(props.minSecondsBetweenCalls()).isAfter(now)) {
				throw AiInterviewException.rateLimited();
			}
			int limit = props.messagesPerDay(tier);
			if (usage.chatsOn(userId, today()) >= limit) {
				throw AiInterviewException.chatQuota(limit);
			}
			// Held until the answer ends (or the timeout, after a crash): one answer at a time per member.
			usage.touchChatRate(userId, heldUntil);
		});
		try {
			List<Scored> found = sources(reader, language, question, turns);
			List<OttoPrompt.Source> sources = found.stream().map(Scored::source).toList();
			return new Prepared(userId, tier,
					new OttoPrompt.Request(language, turns, sources, question, facts.text(language)), shown(question, found),
					now, heldUntil, named);
		}
		catch (RuntimeException e) {
			release(userId, heldUntil, now);
			throw e;
		}
	}

	record Scored(OttoPrompt.Source source, double score) {
	}

	/** The sources worth listing to the reader: none for a site question, else the strong ones, best first. */
	static List<OttoPrompt.Source> shown(String question, List<Scored> found) {
		if (SiteQuestion.about(question)) {
			return List.of();
		}
		return found.stream().filter(s -> s.score() >= MIN_SHOWN_SCORE).limit(MAX_SHOWN).map(Scored::source).toList();
	}

	public Result answer(Prepared p, Consumer<String> onText) {
		try {
			return stream(p, onText);
		}
		finally {
			release(p);
		}
	}

	/** Lets the member ask again (the minimum gap runs from when this question was sent). Safe to call twice. */
	public void release(Prepared p) {
		release(p.userId(), p.heldUntil(), p.askedAt());
	}

	private void release(long userId, Instant heldUntil, Instant askedAt) {
		tx.executeWithoutResult(t -> usage.releaseChatRate(userId, heldUntil, askedAt));
	}

	private Result stream(Prepared p, Consumer<String> onText) {
		OttoPrompt.Request request = p.request();
		int limit = props.messagesPerDay(p.tier());
		String sourceList = request.sources().stream().map(OttoPrompt.Source::href).collect(Collectors.joining(" "));
		// No matching question and nothing about SteelReed itself: the fixed reply, no API call. A site question
		// ("what does Pro include?") goes to the model, which answers it from the site facts.
		if (request.sources().isEmpty() && !SiteQuestion.about(request.question())) {
			String reply = "en".equals(request.lang())
					? "SteelReed has no article on this topic yet. Try a question about Java, Spring, databases or system design."
					: "SteelReed chưa có bài về chủ đề này. Bạn thử hỏi về Java, Spring, cơ sở dữ liệu hay thiết kế hệ thống nhé.";
			onText.accept(reply);
			tx.executeWithoutResult(t -> messages.save(p.userId(), request.lang(), p.tier().name(), request.question(),
					reply, "", "NO_SOURCE", clock.instant(), p.named()));
			return new Result(ModelReply.Outcome.OK, true, used(p.userId()), limit);
		}
		AtomicBoolean shown = new AtomicBoolean();
		ModelReply streamed = model.stream(request, text -> {
			onText.accept(text);
			shown.set(shown.get() || !text.isBlank());
		});
		// Cut short before any text reached the member: billed like every call, but not one of their questions.
		ModelReply reply = streamed.outcome() == ModelReply.Outcome.TRUNCATED && !shown.get()
				? new ModelReply(ModelReply.Outcome.FAILED, streamed.json(), streamed.usage(), null, streamed.model())
				: streamed;
		BigDecimal cost = reply.usage().cost(props.prices());
		tx.executeWithoutResult(t -> {
			usage.record(p.userId(), reply.model() == null ? props.model() : reply.model(), "CHAT",
					reply.outcome().name(), reply.usage(), cost, reply.refusalCategory(), today(), clock.instant(),
					AiUsageRepository.CallRef.chat(p.tier().name()));
			messages.save(p.userId(), request.lang(), p.tier().name(), request.question(), reply.json(), sourceList,
					reply.outcome().name(), clock.instant(), p.named());
		});
		if (reply.outcome() == ModelReply.Outcome.REFUSED) {
			log.info("Otto reply refused (category {})", reply.refusalCategory());
		}
		else if (reply.outcome() != ModelReply.Outcome.OK) {
			log.warn("Otto reply failed: {}", reply.outcome());
		}
		return new Result(reply.outcome(), false, used(p.userId()), limit);
	}

	/**
	 * The best matches for the question (or, when it finds nothing, for it together with the member's previous
	 * question: "and in Spring?"). Readable ones carry an excerpt; ones the tier may not read are locked.
	 */
	List<Scored> sources(AiReader reader, String lang, String question, List<OttoPrompt.Turn> turns) {
		Instant now = clock.instant();
		List<ReferenceHit> hits = references.search(question, lang, props.sources(), props.excerptChars(), now);
		if (hits.isEmpty()) {
			String previous = turns.stream().filter(OttoPrompt.Turn::user).reduce((a, b) -> b).map(OttoPrompt.Turn::text)
				.orElse(null);
			if (previous != null) {
				hits = references.search(previous + " " + question, lang, props.sources(), props.excerptChars(), now);
			}
		}
		List<Scored> out = new ArrayList<>();
		for (ReferenceHit h : hits) {
			boolean readable = reader.reads(h.access());
			out.add(new Scored(new OttoPrompt.Source(out.size() + 1, h.title(), href(lang, h.topic(), h.slug()), !readable,
					readable ? excerpt(h.excerpt()) : null), h.score()));
		}
		return out;
	}

	/** Same as the web's questionHref: Vietnamese pages have no prefix. */
	static String href(String lang, String topic, String slug) {
		return ("en".equals(lang) ? "/en" : "") + "/interview/" + topic + "/" + slug + "/";
	}

	/** Cut at the last line break before the limit, so an excerpt ends on a whole line. */
	private String excerpt(String body) {
		if (body == null || body.length() < props.excerptChars()) {
			return body;
		}
		int cut = body.lastIndexOf('\n');
		return cut > props.excerptChars() / 2 ? body.substring(0, cut) : body;
	}

	/** Kill switch, the shared day / month budgets, or chat's own share of the day. */
	boolean pausedNow() {
		LocalDate today = today();
		return usage.paused() || usage.dayCost(today).compareTo(ai.dailyBudgetUsd()) >= 0
				|| usage.monthCost(today.withDayOfMonth(1)).compareTo(ai.monthlyBudgetUsd()) >= 0
				|| usage.chatDayCost(today).compareTo(props.dailyBudgetUsd()) >= 0;
	}

	private int used(long userId) {
		return tx.execute(t -> usage.chatsOn(userId, today()));
	}

	private AiTier tier(long userId) {
		return reader(userId).tier();
	}

	private AiReader reader(long userId) {
		ProStatus status = entitlements.status(userId);
		return new AiReader(AiTier.of(status.bypass(), status.max(), status.isPro()), status.maxQuestions());
	}

	private LocalDate today() {
		return LocalDate.now(clock.withZone(AiInterviewService.ZONE));
	}

}
