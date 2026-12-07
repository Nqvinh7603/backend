package com.vinhnq.api.contribution.application;

import com.vinhnq.api.mail.application.MailAutomations;
import com.vinhnq.api.mail.application.MailComposer;
import com.vinhnq.api.mail.application.MailService;
import com.vinhnq.api.mail.domain.MailAutomation;
import com.vinhnq.api.mail.domain.MailKinds;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.user.domain.AppUser;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** Contributor-program mails, queued in the caller's transaction (outbox): transactional, no consent needed. */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ContributionMails {

	private final MailService mail;

	private final MailComposer composer;

	private final MailAutomations automations;

	/** Skipped while the admin has this mail switched off (the Pro days are still granted). */
	void accepted(AppUser author, String title, int days) {
		if (!automations.isEnabled(MailAutomation.CONTRIBUTION_ACCEPTED)) {
			return;
		}
		MailLocale locale = MailLocale.ofTag(author.locale());
		mail.enqueue(composer.notice(MailKinds.CONTRIBUTION_ACCEPTED, "contributionAccepted", locale, author.email(),
				author.name(), "/me/contributions/", List.of(), days, title));
	}

}
