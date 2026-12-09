package com.vinhnq.api.leveltest.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.leveltest.domain.LevelTest.AdminRow;
import com.vinhnq.api.leveltest.domain.LevelTest.Attempt;
import com.vinhnq.api.leveltest.domain.LevelTest.BoardRow;
import com.vinhnq.api.leveltest.domain.LevelTest.Prize;
import com.vinhnq.api.leveltest.domain.LevelTest.Tier;
import com.vinhnq.api.leveltest.domain.LevelTestRules;
import com.vinhnq.api.leveltest.persistence.LevelTestRepository;
import com.vinhnq.api.mail.application.MailComposer;
import com.vinhnq.api.mail.application.MailService;
import com.vinhnq.api.mail.domain.MailKinds;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.pro.application.EntitlementService;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Weekly level test board (Mon–Sun, Vietnam time): the best verified Pro attempt of each listed member, by score then
 * shorter time. Every Monday the top 3 of the week before get one more month of Pro (stacked, never shortening) and a
 * mail; one prize row per (week, rank) keeps the job idempotent. The owner can revoke a prize found to be fraud.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class LevelTestBoard {

	public static final int TOP = 20;

	public static final int PRIZES = 3;

	public static final int PRIZE_MONTHS = 1;

	private static final int RANK_WINDOW = 500;

	private final LevelTestRepository attempts;

	private final EntitlementService entitlements;

	private final UserService users;

	private final MailService mail;

	private final MailComposer composer;

	private final AuditService audit;

	@Transactional(readOnly = true)
	public List<BoardRow> board(LocalDate week, int limit) {
		return attempts.board(week, limit);
	}

	/** Rank of this attempt on its week's board, if it is the member's ranked attempt. */
	@Transactional(readOnly = true)
	public Integer rankOf(Attempt attempt) {
		if (!attempt.finished() || !attempt.verified() || attempt.tier() != Tier.PRO || attempt.weekStart() == null) {
			return null;
		}
		return attempts.board(attempt.weekStart(), RANK_WINDOW)
			.stream()
			.filter(r -> r.publicId().equals(attempt.publicId()))
			.map(BoardRow::rank)
			.findFirst()
			.orElse(null);
	}

	/**
	 * Gives the prizes of the week starting {@code week} (top {@value #PRIZES}); ranks already given are skipped.
	 * @return how many prizes were given now
	 */
	@Transactional
	public int award(LocalDate week, Instant now) {
		int given = 0;
		for (BoardRow row : attempts.board(week, PRIZES)) {
			Attempt attempt = attempts.findByPublicId(row.publicId()).orElseThrow();
			Optional<Long> prize = attempts.insertPrize(week, row.rank(), attempt.id(), row.userId(), now);
			if (prize.isEmpty()) {
				continue;
			}
			Optional<Long> entitlement = entitlements.grantPrizeMonths(row.userId(), PRIZE_MONTHS,
					"level test prize #" + row.rank() + " week " + week);
			attempts.setPrizeEntitlement(prize.get(), entitlement.orElse(null));
			users.findById(row.userId()).ifPresent(user -> mailWinner(user, row, week));
			given++;
		}
		return given;
	}

	private void mailWinner(AppUser user, BoardRow row, LocalDate week) {
		MailLocale locale = MailLocale.ofTag(user.locale());
		String weekLabel = week.format(DateTimeFormatter.ofPattern("dd/MM/yyyy"));
		mail.enqueue(composer.notice(MailKinds.LEVEL_TEST_PRIZE, "levelTestPrize", locale, user.email(), user.name(),
				"/level-test/leaderboard/", List.of(), row.rank(), row.score(), weekLabel));
	}

	@Transactional(readOnly = true)
	public List<Prize> prizes(int limit) {
		return attempts.recentPrizes(limit);
	}

	/** Revokes a prize and its Pro month (fraud found); audited. */
	@Transactional
	public Prize revoke(long prizeId, long by, String reason, Instant now) {
		Prize prize = attempts.findPrize(prizeId).orElseThrow(() -> new NotFoundException("No prize " + prizeId));
		String why = reason == null || reason.isBlank() ? "fraud" : reason.strip();
		why = why.length() > 300 ? why.substring(0, 300) : why;
		if (attempts.revokePrize(prizeId, by, why, now) && prize.entitlementId() != null) {
			entitlements.revokeEntitlement(prize.entitlementId(), by, "level test prize revoked: " + why);
		}
		audit.record(by, "level_test.prize.revoke", "level_test_prize:" + prizeId, Map.of("reason", why));
		return attempts.findPrize(prizeId).orElseThrow();
	}

	@Transactional(readOnly = true)
	public List<AdminRow> adminPage(boolean flaggedOnly, Long beforeId, int limit) {
		return attempts.adminPage(flaggedOnly, beforeId, limit);
	}

	/** The previous Vietnam week (the one the Monday job pays out). */
	public static LocalDate previousWeek(Instant now) {
		return LevelTestRules.weekStart(now).minusWeeks(1);
	}


}
