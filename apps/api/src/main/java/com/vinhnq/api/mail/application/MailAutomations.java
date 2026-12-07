package com.vinhnq.api.mail.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.mail.domain.MailAutomation;
import com.vinhnq.api.mail.persistence.MailAutomationRepository;
import com.vinhnq.api.shared.domain.ConflictException;
import java.util.EnumMap;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The admin's on/off switch per automated mail. Senders ask {@link #isEnabled} right before queueing, so switching one
 * off stops new mails at the next job run; rows already in the outbox still go out.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class MailAutomations {

	static final String AUDIT_ACTION = "mail.automation.change";

	private final MailAutomationRepository repository;

	private final AuditService audit;

	/** Always true for mails without a switch. */
	@Transactional(readOnly = true)
	public boolean isEnabled(MailAutomation automation) {
		return !automation.toggleable() || repository.enabled(automation.key()).orElse(automation.defaultEnabled());
	}

	@Transactional(readOnly = true)
	public Map<MailAutomation, Boolean> states() {
		Map<String, Boolean> stored = repository.all();
		Map<MailAutomation, Boolean> states = new EnumMap<>(MailAutomation.class);
		for (MailAutomation automation : MailAutomation.values()) {
			states.put(automation, !automation.toggleable() || stored.getOrDefault(automation.key(), automation.defaultEnabled()));
		}
		return states;
	}

	/**
	 * Switches one automated mail on or off; every actual change is audit-logged.
	 *
	 * @throws ConflictException for a mail that has no switch (sign-in, account deletion, Pro notices, campaigns)
	 */
	@Transactional
	public boolean setEnabled(long actorId, MailAutomation automation, boolean enabled) {
		if (!automation.toggleable()) {
			throw new ConflictException("This mail is always sent and cannot be switched off");
		}
		boolean previous = isEnabled(automation);
		repository.save(automation.key(), enabled, actorId);
		if (previous != enabled) {
			audit.record(actorId, AUDIT_ACTION, "mail_automation:" + automation.key(),
					Map.of("from", previous, "to", enabled));
		}
		return enabled;
	}

}
