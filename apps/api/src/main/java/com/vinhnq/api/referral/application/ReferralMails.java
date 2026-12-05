package com.vinhnq.api.referral.application;

import com.vinhnq.api.mail.application.MailComposer;
import com.vinhnq.api.mail.application.MailService;
import com.vinhnq.api.mail.domain.MailKinds;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.user.domain.AppUser;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** Referral emails, queued in the caller's transaction (outbox). The friend is named by display name, never by email. */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ReferralMails {

	private final MailService mail;

	private final MailComposer composer;

	void referrerRewarded(AppUser referrer, AppUser friend, int days) {
		MailLocale locale = MailLocale.ofTag(referrer.locale());
		String friendName = friend.name() == null || friend.name().isBlank()
				? composer.text("referralRewarded.someone", locale) : friend.name().strip();
		mail.enqueue(composer.notice(MailKinds.REFERRAL_REWARDED, "referralRewarded", locale, referrer.email(),
				referrer.name(), "/me/invite/", List.of(), days, friendName));
	}

}
