package com.vinhnq.api.resultshare.application;

import com.vinhnq.api.activation.application.FunnelService;
import com.vinhnq.api.activation.domain.FunnelEvent;
import com.vinhnq.api.aiinterview.application.AiInterviewService;
import com.vinhnq.api.aiinterview.domain.AiSession;
import com.vinhnq.api.leveltest.application.LevelTestService;
import com.vinhnq.api.leveltest.domain.LevelTest;
import com.vinhnq.api.resultshare.domain.ResultShare;
import com.vinhnq.api.resultshare.domain.ResultShare.AiGrade;
import com.vinhnq.api.resultshare.domain.ResultShare.Area;
import com.vinhnq.api.resultshare.domain.ResultShare.Kind;
import com.vinhnq.api.resultshare.domain.ResultShare.LevelResult;
import com.vinhnq.api.resultshare.persistence.ResultShareRepository;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.domain.ShortName;
import com.vinhnq.api.shared.domain.TooManyRequestsException;
import com.vinhnq.api.user.application.UserService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Shareable result cards: the member picks one of their own graded answers or finished level tests; the card is built
 * here from the source (never from what the browser sends), so it cannot claim a score the member did not get. At most
 * {@link #MAX_PER_HOUR} new cards per member and hour; sharing the same result again returns the same card.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ResultShareService {

	public static final int MAX_PER_HOUR = 20;

	static final Duration WINDOW = Duration.ofHours(1);

	private static final Pattern ATTEMPT_ID = Pattern.compile("[a-z0-9]{6,16}");

	private final ResultShareRepository shares;

	private final AiInterviewService aiInterview;

	private final LevelTestService levelTests;

	private final UserService users;

	private final FunnelService funnel;

	private final Clock clock;

	/** What to share: an AI-graded item ({@code session} + {@code position}) or a level test ({@code attempt}). */
	public record Source(Kind kind, String session, Integer position, String attempt) {
	}

	/** @param created false when the member had already shared this result (same name choice) */
	public record Created(ResultShare share, boolean created) {
	}

	@Transactional
	public Created create(long userId, Source source, boolean showName) {
		Instant now = clock.instant();
		Built built = switch (source.kind()) {
			case AI_GRADE -> aiGrade(userId, source);
			case LEVEL_TEST -> levelTest(userId, source, now);
		};
		Optional<ResultShare> existing = shares.findExisting(userId, source.kind(), built.ref(), showName);
		if (existing.isPresent()) {
			return new Created(existing.get(), false);
		}
		if (shares.countSince(userId, now.minus(WINDOW)) >= MAX_PER_HOUR) {
			throw new TooManyRequestsException("At most " + MAX_PER_HOUR + " shared results per hour", WINDOW);
		}
		String name = showName ? ShortName.of(users.requireById(userId).name()) : null;
		ResultShare share = new ResultShare(ResultShare.newId(), source.kind(), built.lang(), name, now,
				built.aiGrade(), built.levelTest());
		if (!shares.insert(share, userId, built.ref(), showName)) {
			return new Created(shares.findExisting(userId, source.kind(), built.ref(), showName).orElseThrow(), false);
		}
		funnel.record(userId, FunnelEvent.SHARE_CREATED, source.kind().key(), now);
		return new Created(share, true);
	}

	@Transactional(readOnly = true)
	public Optional<ResultShare> find(String id) {
		return ResultShare.isId(id) ? shares.find(id) : Optional.empty();
	}

	/** The card existed and its owner deleted it (the page says so instead of 404). */
	@Transactional(readOnly = true)
	public boolean isDeleted(String id) {
		return ResultShare.isId(id) && shares.isDeleted(id);
	}

	@Transactional(readOnly = true)
	public boolean isOwner(String id, long userId) {
		return ResultShare.isId(id) && shares.isOwner(id, userId);
	}

	/** The owner deletes their card; anyone else (or an unknown / already deleted card) gets 404. */
	@Transactional
	public void delete(String id, long userId) {
		if (!ResultShare.isId(id) || !shares.delete(id, userId, clock.instant())) {
			throw new NotFoundException("No such shared result");
		}
	}

	/** A visitor opened the page (the web proxy reports it with its guest key): share_viewed, detail = kind. */
	public boolean viewed(String id, String guestKey) {
		return find(id).map(s -> funnel.recordGuest(guestKey, FunnelEvent.SHARE_VIEWED, s.kind().key()))
			.orElse(false);
	}

	private record Built(String ref, String lang, AiGrade aiGrade, LevelResult levelTest) {
	}

	private Built aiGrade(long userId, Source source) {
		UUID sessionId;
		try {
			sessionId = UUID.fromString(source.session() == null ? "" : source.session());
		}
		catch (IllegalArgumentException e) {
			throw new NotFoundException("No such session");
		}
		if (source.position() == null) {
			throw new InvalidInputException("position is required");
		}
		AiSession session = aiInterview.get(userId, sessionId);
		AiSession.Item item = session.item(source.position());
		if (item == null) {
			throw new NotFoundException("No such question");
		}
		if (!item.answered()) {
			throw new ConflictException("Answer the question before sharing its grade");
		}
		AiGrade grade = new AiGrade(item.slug(), item.topic(), item.title(), item.grade().score(),
				item.grade().passed(), item.grade().covered());
		return new Built(sessionId + ":" + item.position(), lang(session.lang()), grade, null);
	}

	private Built levelTest(long userId, Source source, Instant now) {
		if (source.attempt() == null || !ATTEMPT_ID.matcher(source.attempt()).matches()) {
			throw new NotFoundException("No such level test");
		}
		LevelTest.Report report = levelTests.report(userId, source.attempt(), now);
		LevelTest.Attempt attempt = report.attempt();
		List<Area> areas = report.full() ? report.grade().areas().stream().map(ResultShareService::area).toList()
				: List.of();
		Area weak = report.grade().weakToStrong().stream().findFirst().map(ResultShareService::area).orElse(null);
		LevelResult result = new LevelResult(attempt.level() == null ? null : attempt.level().key(),
				attempt.score() == null ? 0 : attempt.score(), attempt.verified(), areas, weak);
		return new Built(attempt.publicId(), lang(attempt.lang()), null, result);
	}

	private static Area area(LevelTest.AreaScore a) {
		return new Area(a.area().key(), a.correct(), a.total(), a.percent());
	}

	private static String lang(String lang) {
		return "en".equals(lang) ? "en" : "vi";
	}

}
