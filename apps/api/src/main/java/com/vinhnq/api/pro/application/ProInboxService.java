package com.vinhnq.api.pro.application;

import com.vinhnq.api.pro.domain.AdminOrder;
import com.vinhnq.api.pro.domain.AdminRequest;
import com.vinhnq.api.pro.domain.InboxItem;
import com.vinhnq.api.pro.domain.InboxPage;
import com.vinhnq.api.pro.domain.InboxQuery;
import com.vinhnq.api.pro.persistence.BankTransferRepository;
import com.vinhnq.api.pro.persistence.InboxRepository;
import com.vinhnq.api.pro.persistence.InboxRepository.Key;
import com.vinhnq.api.pro.persistence.OrderReminderRepository;
import com.vinhnq.api.pro.persistence.PaymentRepository;
import com.vinhnq.api.pro.persistence.RequestRepository;
import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RbacPolicy;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The admin "Đơn hàng" table (members.approve): payment orders and Pro requests together, rows needing an admin
 * pinned on top. Five reads per page: the keys, the orders and the requests of that page (no N+1), the counts, the
 * summary of real orders.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ProInboxService {

	private final InboxRepository inbox;

	private final PaymentRepository payments;

	private final RequestRepository requests;

	private final Clock clock;

	private final BankTransferRepository transfers;

	private final OrderReminderRepository reminders;

	@Transactional(readOnly = true)
	public InboxPage page(Actor actor, InboxQuery query) {
		RbacPolicy.require(actor, Permission.ORDERS_VIEW);
		Instant now = clock.instant();
		List<Key> keys = inbox.page(query, now);
		Map<Long, AdminOrder> orders = payments.adminByIds(ids(keys, "ORDER"))
			.stream()
			.collect(Collectors.toMap(o -> o.order().id(), Function.identity()));
		Map<Long, AdminRequest> asked = requests.adminByIds(ids(keys, "REQUEST"))
			.stream()
			.collect(Collectors.toMap(r -> r.request().id(), Function.identity()));
		List<InboxItem> items = keys.stream()
			.map(key -> new InboxItem(key.kind(), key.pinned(),
					"ORDER".equals(key.kind()) ? orders.get(key.id()) : null,
					"REQUEST".equals(key.kind()) ? asked.get(key.id()) : null))
			.toList();
		long[] counts = inbox.counts(query, now);
		return new InboxPage(items, query.page(), query.size(), counts[0], counts[1], summary(query, now));
	}

	private InboxPage.Summary summary(InboxQuery query, Instant now) {
		InboxPage.Summary orders = inbox.summary(query, now);
		OrderReminderRepository.Stats reminded = reminders.stats(query.from(), query.to());
		return new InboxPage.Summary(orders.paid(), orders.revenueVnd(), orders.pending(), orders.claimed(),
				orders.requests(), transfers.countOpen(), orders.pendingBrowsing(), reminded.sent(),
				reminded.paidAfter());
	}

	private static List<Long> ids(List<Key> keys, String kind) {
		return keys.stream().filter(key -> kind.equals(key.kind())).map(Key::id).toList();
	}

}
