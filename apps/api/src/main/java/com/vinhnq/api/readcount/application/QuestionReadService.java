package com.vinhnq.api.readcount.application;

import com.vinhnq.api.content.application.ContentStatusService;
import com.vinhnq.api.readcount.domain.ReaderAgent;
import com.vinhnq.api.readcount.persistence.QuestionReadRepository;
import com.vinhnq.api.shared.security.Impersonation;
import java.time.Instant;
import java.time.LocalDate;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Questions a signed-in member actually read (free and Pro): the question page sends one beacon after ~10 s with the
 * tab visible. One row per member, question and Vietnam day, at most {@code app.question-read.daily-cap} questions a
 * day. Bots (by User-Agent), unknown questions and the owner acting as a member are dropped silently. Kept apart from
 * question_view (the Pro limit and sharing log), so reads never spend the Pro daily limit. Referral activation counts
 * these rows as server-recorded study.
 */
@Slf4j
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class QuestionReadService {

	/** {@code <topic>/<slug>}, the same key as question_view and pro_trial_use. */
	private static final Pattern KEY = Pattern.compile("([a-z0-9][a-z0-9-]{0,98})/([a-z0-9][a-z0-9-]{0,99})");

	/** What happened to one beacon (for tests and logs; the endpoint always answers 204). */
	public enum Outcome {

		RECORDED, ALREADY_RECORDED, BOT, UNKNOWN_QUESTION, DAILY_CAP, IMPERSONATED

	}

	private final QuestionReadRepository reads;

	private final ContentStatusService content;

	private final QuestionReadProperties properties;

	@Transactional
	public Outcome record(long userId, String question, String userAgent, Instant now) {
		if (!ReaderAgent.isReader(userAgent)) {
			return Outcome.BOT;
		}
		Matcher key = question == null ? null : KEY.matcher(question);
		if (key == null || !key.matches() || !content.isQuestion(key.group(1), key.group(2))) {
			return Outcome.UNKNOWN_QUESTION;
		}
		if (Impersonation.active()) {
			return Outcome.IMPERSONATED;
		}
		LocalDate day = LocalDate.ofInstant(now, ReadCountService.DAY_ZONE);
		if (reads.countOn(userId, day) >= properties.dailyCap()) {
			return Outcome.DAILY_CAP;
		}
		return reads.insert(userId, day, question, now) ? Outcome.RECORDED : Outcome.ALREADY_RECORDED;
	}

	@Scheduled(cron = "${app.question-read.purge-cron:0 40 3 * * *}", zone = "Asia/Ho_Chi_Minh")
	@SchedulerLock(name = "question-read-purge", lockAtMostFor = "PT10M")
	public void scheduledPurge() {
		int purged = purgeOld(Instant.now());
		if (purged > 0) {
			log.info("question reads: {} old rows purged", purged);
		}
	}

	/** Drops days older than {@code app.question-read.retention}. */
	@Transactional
	public int purgeOld(Instant now) {
		return reads.deleteBefore(LocalDate.ofInstant(now.minus(properties.retention()), ReadCountService.DAY_ZONE));
	}

}
