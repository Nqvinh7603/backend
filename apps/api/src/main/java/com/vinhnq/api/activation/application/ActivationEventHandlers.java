package com.vinhnq.api.activation.application;

import com.vinhnq.api.activation.domain.FunnelEvent;
import com.vinhnq.api.newsletter.domain.ReengageSent;
import com.vinhnq.api.newsletter.domain.StarterMailSent;
import com.vinhnq.api.pro.domain.ProOrderClaimed;
import com.vinhnq.api.pro.domain.ProOrderCreated;
import com.vinhnq.api.pro.domain.ProGiftChanged;
import com.vinhnq.api.pro.domain.ProOrderPaid;
import com.vinhnq.api.pro.domain.ProTrialUsed;
import com.vinhnq.api.user.domain.AccountCreated;
import com.vinhnq.api.user.domain.AccountVerified;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Funnel events raised by other modules, recorded right after their commit (own transaction). Counting is best effort:
 * a failure is logged, never thrown, so the publication completes and the member's action stays done.
 */
@Slf4j
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ActivationEventHandlers {

	private final FunnelService funnel;

	private final WelcomeMailService welcome;

	private final UpsellService upsells;

	@TransactionalEventListener
	public void on(AccountCreated event) {
		record(event.userId(), FunnelEvent.SIGNUP, "");
		if (event.verified()) {
			// First Google sign-in with an email Google vouches for: welcome now.
			sendWelcome(event.userId());
		}
	}

	/** A password account opened its verification link (or linked Google): welcome, once (the service dedupes). */
	@TransactionalEventListener
	public void on(AccountVerified event) {
		sendWelcome(event.userId());
	}

	private void sendWelcome(long userId) {
		try {
			welcome.send(userId);
		}
		catch (RuntimeException ex) {
			log.warn("welcome mail not queued for user {}", userId, ex);
		}
	}

	@TransactionalEventListener
	public void on(ProTrialUsed event) {
		record(event.userId(), FunnelEvent.PRO_TRIAL_USED, event.kind().key());
		try {
			// Reaching for Pro content ends the new member's quiet period for proactive upsells.
			upsells.proOpened(event.userId());
		}
		catch (RuntimeException ex) {
			log.warn("pro_opened not stored for user {}", event.userId(), ex);
		}
	}

	@TransactionalEventListener
	public void on(ProOrderCreated event) {
		record(event.userId(), FunnelEvent.ORDER_CREATED, event.promo() ? "promo" : "");
	}

	@TransactionalEventListener
	public void on(ProOrderClaimed event) {
		record(event.userId(), FunnelEvent.ORDER_CLAIMED, "");
	}

	@TransactionalEventListener
	public void on(ProOrderPaid event) {
		record(event.userId(), FunnelEvent.ORDER_CONFIRMED, "");
	}

	@TransactionalEventListener
	public void on(ProGiftChanged event) {
		FunnelEvent funnelEvent = switch (event.change()) {
			case REDEEMED -> FunnelEvent.GIFT_REDEEMED;
			case UNLOCKED -> FunnelEvent.GIFT_UNLOCKED;
			case EXPIRED -> FunnelEvent.GIFT_EXPIRED;
		};
		record(event.userId(), funnelEvent, event.code().toLowerCase(java.util.Locale.ROOT));
	}

	@TransactionalEventListener
	public void on(ReengageSent event) {
		record(event.userId(), FunnelEvent.REENGAGE_SENT, event.pendingStep());
	}

	@TransactionalEventListener
	public void on(StarterMailSent event) {
		record(event.userId(), FunnelEvent.STARTER_MAIL_SENT, "day" + event.mail());
	}

	private void record(long userId, FunnelEvent event, String detail) {
		try {
			funnel.record(userId, event, detail);
		}
		catch (RuntimeException ex) {
			log.warn("funnel event {} not recorded for user {}", event.key(), userId, ex);
		}
	}

}
