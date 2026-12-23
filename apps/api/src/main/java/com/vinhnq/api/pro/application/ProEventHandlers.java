package com.vinhnq.api.pro.application;

import com.vinhnq.api.invite.domain.InviteAccepted;
import com.vinhnq.api.pro.domain.EntitlementSource;
import com.vinhnq.api.pro.domain.PaymentOrder;
import com.vinhnq.api.pro.domain.ProOrderClaimed;
import com.vinhnq.api.pro.domain.ProOrderPaid;
import com.vinhnq.api.pro.persistence.PaymentRepository;
import com.vinhnq.api.user.application.UserService;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.modulith.events.ApplicationModuleListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Side effects the Pro module runs once another transaction has committed. Every publication is recorded in
 * {@code event_publication} with the change that raised it, deleted when its listener's transaction commits, and handed
 * out again on restart if it never did (Spring Modulith event publication registry).
 * <ul>
 * <li>Mails: {@link ApplicationModuleListener} (async, own transaction): the request never waits on composing them,
 * and a mail problem can never undo the payment it reports.</li>
 * <li>Invite Pro grant: synchronous after the commit (own transaction), so the member who just accepted already sees
 * Pro in the very response that signs them in.</li>
 * </ul>
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ProEventHandlers {

	private final EntitlementService entitlements;

	private final PaymentRepository payments;

	private final UserService users;

	private final ProMails mails;

	/** An invite that bundles Pro: grant the INVITE entitlement it promised. */
	@TransactionalEventListener
	@Transactional(propagation = Propagation.REQUIRES_NEW)
	public void on(InviteAccepted event) {
		if (event.grantPro()) {
			entitlements.grant(event.userId(), EntitlementSource.INVITE, null, event.proUntil(), event.invitedBy(),
					"invite " + event.inviteId(), null);
		}
	}

	/** "I've paid": tell the admin, with the member, amount and plan. */
	@ApplicationModuleListener
	void on(ProOrderClaimed event) {
		PaymentOrder order = payments.findByCode(event.orderCode()).orElseThrow();
		mails.claimed(users.requireById(event.userId()), order, payments.plan(order.planCode(), java.time.Instant.now()).orElse(null));
	}

	/** Confirmed order: "payment received" mail with the plan and the end of the Pro period. */
	@ApplicationModuleListener
	void on(ProOrderPaid event) {
		PaymentOrder order = payments.findByCode(event.orderCode()).orElseThrow();
		if (order.isCombo()) {
			// Combo: one mail naming both what was bought (Pro until … and the six notebooks).
			mails.comboPaid(users.requireById(event.userId()), order,
					payments.plan(order.planCode(), java.time.Instant.now()).orElse(null), event.periodEnd());
			return;
		}
		if (order.isCourse()) {
			mails.coursePaid(users.requireById(event.userId()), order,
					payments.plan(order.planCode(), java.time.Instant.now()).orElse(null));
			return;
		}
		if (order.isNotebook()) {
			mails.notebookPaid(users.requireById(event.userId()), order,
					payments.plan(order.planCode(), java.time.Instant.now()).orElse(null));
			return;
		}
		if (order.isMax()) {
			// Thư Max nói rõ Pro còn bao nhiêu ngày được giữ và chạy tiếp từ ngày nào.
			mails.maxPaid(users.requireById(event.userId()), order,
					payments.plan(order.planCode(), java.time.Instant.now()).orElse(null),
					entitlements.timeline(event.userId()));
			return;
		}
		mails.paid(users.requireById(event.userId()), order, payments.plan(order.planCode(), java.time.Instant.now()).orElse(null),
				event.periodEnd());
	}

}
