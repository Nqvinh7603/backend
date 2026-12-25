package com.vinhnq.api.aiinterview.application;

import com.vinhnq.api.aiinterview.domain.AiInterviewException;
import com.vinhnq.api.aiinterview.domain.Profanity;
import com.vinhnq.api.aiinterview.persistence.AiUsageRepository;
import com.vinhnq.api.aiinterview.persistence.OttoStrikeRepository;
import com.vinhnq.api.mail.application.MailComposer;
import com.vinhnq.api.mail.application.MailService;
import com.vinhnq.api.mail.domain.MailKinds;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.shared.security.Impersonation;
import com.vinhnq.api.user.application.UserAdminService;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * The rule against swearing at Otto (Terms, "Fair use"): the first message is answered with a warning, in the chat and
 * by mail; the next one disables the account (signed out everywhere, plans unusable; an admin can enable it again, and
 * nothing of the plan is deleted). The message never reaches the model and costs no quota. Staff are exempt.
 */
@Component
class OttoConduct {

	/** A repeat this soon after the warning (double click, second tab) is warned again, not counted. */
	static final Duration GRACE = Duration.ofMinutes(1);

	private final OttoStrikeRepository strikes;

	private final AiUsageRepository usage;

	private final UserAdminService users;

	private final MailService mail;

	private final MailComposer composer;

	private final Clock clock;

	private final TransactionTemplate tx;

	OttoConduct(OttoStrikeRepository strikes, AiUsageRepository usage, UserAdminService users, MailService mail,
			MailComposer composer, Clock clock, PlatformTransactionManager transactions) {
		this.strikes = strikes;
		this.usage = usage;
		this.users = users;
		this.mail = mail;
		this.composer = composer;
		this.clock = clock;
		this.tx = new TransactionTemplate(transactions);
	}

	/** Throws when the message swears; what it decided is committed before that. */
	void check(long userId, String question) {
		// The owner acting as a member must not cost that member their account.
		if (!Profanity.in(question) || Impersonation.active()) {
			return;
		}
		AiInterviewException refusal = tx.execute(t -> judge(userId, question));
		if (refusal != null) {
			throw refusal;
		}
	}

	private AiInterviewException judge(long userId, String question) {
		// One at a time per member: two messages sent together cannot both be the first, or warn and lock at once.
		usage.lockChatRate(userId);
		AppUser user = users.get(userId);
		if (!SystemRole.MEMBER.is(user.role().key())) {
			return null;
		}
		Instant now = clock.instant();
		Optional<Instant> warnedAt = strikes.lastAt(userId);
		if (warnedAt.isPresent() && now.isBefore(warnedAt.get().plus(GRACE))) {
			return AiInterviewException.conductWarning();
		}
		strikes.add(userId, question, now);
		if (warnedAt.isEmpty()) {
			send(user, MailKinds.CONDUCT_WARNING, "conductWarning", "/terms/");
			return AiInterviewException.conductWarning();
		}
		users.disableForAbuse(userId, "otto_swearing");
		send(user, MailKinds.CONDUCT_LOCKED, "conductLocked", "/terms/");
		return AiInterviewException.conductLocked();
	}

	/** An admin reminds the author of a message from before the rule. Not a counted offence; the caller has a transaction. */
	void remind(long userId) {
		send(users.get(userId), MailKinds.CONDUCT_REMINDER, "conductReminder", "/terms/");
	}

	private void send(AppUser user, String kind, String copy, String path) {
		if (user.email() != null) {
			mail.enqueue(composer.notice(kind, copy, MailLocale.ofTag(user.locale()), user.email(), user.name(), path,
					List.of()));
		}
	}

}
