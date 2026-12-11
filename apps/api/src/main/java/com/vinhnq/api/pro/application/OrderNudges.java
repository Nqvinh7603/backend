package com.vinhnq.api.pro.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.pro.domain.AdminOrder;
import com.vinhnq.api.pro.domain.OrderStatus;
import com.vinhnq.api.pro.domain.PaymentOrder;
import com.vinhnq.api.pro.domain.ProException;
import com.vinhnq.api.pro.persistence.PaymentRepository;
import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RbacPolicy;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * "Nhắc đơn" (10/12/2026): an admin sends one personal mail about a PENDING order whose buyer stopped at the VietQR
 * step. At most one per order ({@code payment_order.nudged_at}), and only when the buyer copied the payment details
 * or claimed (11/12/2026: checkout creates an order on open, so the rest only looked at prices). Transactional mail
 * about the buyer's own order: no consent check, not bulk, so no marketing / daily cap. Same permission as confirming
 * an order.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class OrderNudges {

	/** The PRO_3M 39k offer line is shown through this day (Vietnam time). */
	static final LocalDate OFFER_LAST_DAY = LocalDate.of(2026, 12, 12);

	static final String OFFER_PLAN = "PRO_3M";

	private final PaymentRepository payments;

	private final UserService users;

	private final ProMails mails;

	private final AuditService audit;

	private final ProProperties properties;

	private final Clock clock;

	/**
	 * @return the order row with its new {@code nudgedAt}; 409 when not PENDING or already nudged, 409 no_intent when the
	 * buyer never copied the payment details (stage OPENED / QR), 404 unknown code
	 */
	@Transactional
	public AdminOrder nudge(Actor actor, String code) {
		RbacPolicy.require(actor, Permission.MEMBERS_APPROVE);
		PaymentOrder order = payments.lockByCode(code).orElseThrow(() -> new NotFoundException("No order " + code));
		if (order.status() != OrderStatus.PENDING) {
			throw new ConflictException("Only a PENDING order can be nudged");
		}
		AdminOrder row = payments.adminByIds(List.of(order.id())).getFirst();
		if (row.intentStage() == null || !row.intentStage().showsIntent()) {
			// Checkout creates the order as soon as the page opens: no copied memo / amount / account, no intent to pay.
			throw new ProException(409, "no_intent", "The buyer only looked at checkout, never copied the payment details");
		}
		AppUser buyer = users.findById(order.userId())
			.filter(AppUser::isActive)
			.orElseThrow(() -> new ConflictException("The buyer's account is not active"));
		Instant now = clock.instant();
		if (!payments.markNudged(order.id(), now)) {
			throw new ConflictException("This order was already nudged");
		}
		mails.orderNudge(buyer, order, payments.plan(order.planCode(), now).orElse(null),
				offerLine(order.planCode(), now, properties.dayZone()));
		audit.record(actor.userId(), "pro.order.nudge", "payment_order:" + code, Map.of("user", order.userId()));
		return payments.adminByIds(List.of(order.id())).getFirst();
	}

	/** The "39k for 3 months until 23:59 12/12" sentence: PRO_3M orders, on or before 12/12/2026 Vietnam time. */
	static boolean offerLine(String planCode, Instant now, ZoneId zone) {
		return OFFER_PLAN.equals(planCode) && !now.atZone(zone).toLocalDate().isAfter(OFFER_LAST_DAY);
	}

}
