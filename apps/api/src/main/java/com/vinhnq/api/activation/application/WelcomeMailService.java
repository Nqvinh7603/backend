package com.vinhnq.api.activation.application;

import com.vinhnq.api.activation.domain.Onboarding;
import com.vinhnq.api.activation.persistence.OnboardingRepository;
import com.vinhnq.api.mail.application.MailAutomations;
import com.vinhnq.api.mail.application.MailComposer;
import com.vinhnq.api.mail.application.MailService;
import com.vinhnq.api.mail.domain.MailAutomation;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.mail.domain.WelcomeMail;
import com.vinhnq.api.pro.application.ProTrialProperties;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Clock;
import java.time.Instant;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * The one transactional welcome mail, right after the email is proven: the verification link of a password account,
 * or the first Google sign-in. Not marketing: no consent check and not counted in the monthly marketing cap. At most
 * once per member: a {@code welcome_mail} row is claimed in the transaction that queues the mail. Only for
 * accounts in their first {@link Onboarding#WINDOW}, so a long-time member who links Google later gets nothing.
 */
@Service
public class WelcomeMailService {

	public static final String REF = "email-welcome";

	/** Free starter items (access: free in the content), the same ones the onboarding checklist and /welcome/ use. */
	static final String QUESTION_PATH = "/interview/caching-redis/cache-aside-pattern/";

	static final String SIMULATION_PATH = "/architecture/kafka-consumer-group/";

	static final String SQL_PATH = "/practice/sql/wallet-count-per-user/";

	private final OnboardingRepository onboarding;

	private final UserService users;

	private final MailService mail;

	private final MailComposer composer;

	private final ProTrialProperties trial;

	private final MailAutomations automations;

	private final String baseUrl;

	private final Clock clock = Clock.systemUTC();

	WelcomeMailService(OnboardingRepository onboarding, UserService users, MailService mail, MailComposer composer,
			ProTrialProperties trial, MailAutomations automations, AppProperties app) {
		this.onboarding = onboarding;
		this.users = users;
		this.mail = mail;
		this.composer = composer;
		this.trial = trial;
		this.automations = automations;
		this.baseUrl = app.baseUrl();
	}

	/** @return true when the mail was queued by this call */
	@Transactional(propagation = Propagation.REQUIRES_NEW)
	public boolean send(long userId) {
		AppUser user = users.findById(userId).orElse(null);
		Instant now = clock.instant();
		if (user == null || !user.isActive() || !now.isBefore(user.createdAt().plus(Onboarding.WINDOW))
				|| !automations.isEnabled(MailAutomation.WELCOME)) {
			return false;
		}
		if (!onboarding.claimWelcomeMail(userId, now)) {
			return false;
		}
		MailLocale locale = MailLocale.ofTag(user.locale());
		mail.enqueue(composer.welcome(locale, user.email(), new WelcomeMail(url(locale, QUESTION_PATH),
				url(locale, SIMULATION_PATH), url(locale, SQL_PATH), trial.answersPerDay())));
		return true;
	}

	String url(MailLocale locale, String path) {
		return baseUrl + (locale == MailLocale.EN ? "/en" : "") + path + "?ref=" + REF;
	}

}
