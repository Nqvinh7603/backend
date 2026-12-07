package com.vinhnq.api.account.application;

import com.vinhnq.api.account.persistence.AccountDeletionRepository;
import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.mail.application.MailComposer;
import com.vinhnq.api.mail.application.MailService;
import com.vinhnq.api.mail.domain.MailKinds;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.user.domain.AppUser;
import java.util.List;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Erases one account in a single transaction (all or nothing): orders anonymised, the referral row detached, email-keyed
 * rows erased, audit details scrubbed, the app_user row deleted (cascading to every per-member table), comment counts
 * recounted, one audit row ("account.delete", no PII) and the confirmation mail queued in the outbox.
 */
@Slf4j
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AccountEraser {

	static final String AUDIT_ACTION = "account.delete";

	private final AccountDeletionRepository repository;

	private final AuditService audit;

	private final MailService mail;

	private final MailComposer composer;

	/** @return false when the account was already gone (a second tab) */
	@Transactional
	public boolean erase(AppUser user) {
		if (!repository.lockUser(user.id())) {
			return false;
		}
		List<AccountDeletionRepository.Thread> threads = repository.commentThreads(user.id());
		int orders = repository.anonymiseOrders(user.id());
		repository.detachReferral(user.id());
		repository.eraseByEmail(user.id(), user.email());
		repository.scrubAudit(user.email());
		repository.deleteUser(user.id());
		repository.recount(threads);
		audit.record(null, AUDIT_ACTION, "user:" + user.id(), Map.of("ordersKept", orders));
		MailLocale locale = MailLocale.ofTag(user.locale());
		mail.enqueue(composer.notice(MailKinds.ACCOUNT_DELETED, "accountDeleted", locale, user.email(), user.name(), "/",
				List.of()));
		log.info("account {} deleted by its owner ({} orders kept anonymised)", user.id(), orders);
		return true;
	}

}
