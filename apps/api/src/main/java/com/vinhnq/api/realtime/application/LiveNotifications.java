package com.vinhnq.api.realtime.application;

import com.vinhnq.api.invite.domain.InviteAccepted;
import com.vinhnq.api.pro.domain.ProGiftChanged;
import com.vinhnq.api.pro.domain.ProGranted;
import com.vinhnq.api.pro.domain.ProOrderCreated;
import com.vinhnq.api.pro.domain.ProOrderPaid;
import com.vinhnq.api.shared.realtime.LiveEvents;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Domain events → live browser events, after the commit (a rolled-back payment never shows "paid"). Members get their
 * own events; staff with {@code orders.view} get order toasts (order code and plan only, no member identity).
 * Bug-report and AI-refusal toasts are not wired yet: those features are not on main; call
 * {@link LiveEvents#toPermission} from their own module when they land.
 */
@Component
class LiveNotifications {

	static final String ORDERS_VIEW = "orders.view";

	private final LiveEvents live;

	LiveNotifications(LiveEvents live) {
		this.live = live;
	}

	@TransactionalEventListener(fallbackExecution = true)
	void on(ProOrderPaid e) {
		live.toUser(e.userId(), "order.paid", withEnd(Map.of("code", e.orderCode()), e.periodEnd()));
		live.toPermission(ORDERS_VIEW, "admin.order.paid", Map.of("code", e.orderCode()));
	}

	@TransactionalEventListener(fallbackExecution = true)
	void on(ProOrderCreated e) {
		live.toPermission(ORDERS_VIEW, "admin.order.created",
				Map.of("code", e.orderCode(), "plan", e.planCode(), "promo", e.promo()));
	}

	@TransactionalEventListener(fallbackExecution = true)
	void on(ProGranted e) {
		live.toUser(e.userId(), "pro.granted", withEnd(Map.of("source", "admin"), e.expiresAt()));
	}

	@TransactionalEventListener(fallbackExecution = true)
	void on(ProGiftChanged e) {
		if (e.change() != ProGiftChanged.Change.EXPIRED) {
			live.toUser(e.userId(), "pro.gift", Map.of("change", e.change().name()));
		}
	}

	@TransactionalEventListener(fallbackExecution = true)
	void on(InviteAccepted e) {
		if (e.grantPro()) {
			live.toUser(e.userId(), "pro.granted", withEnd(Map.of("source", "invite"), e.proUntil()));
		}
	}

	private static Map<String, Object> withEnd(Map<String, Object> base, Instant end) {
		Map<String, Object> data = new HashMap<>(base);
		if (end != null) {
			data.put("expiresAt", end.toString());
		}
		return data;
	}

}
