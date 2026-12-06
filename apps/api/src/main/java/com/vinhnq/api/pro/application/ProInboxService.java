package com.vinhnq.api.pro.application;

import com.vinhnq.api.pro.domain.AdminOrder;
import com.vinhnq.api.pro.domain.AdminRequest;
import com.vinhnq.api.pro.domain.InboxItem;
import com.vinhnq.api.pro.domain.InboxPage;
import com.vinhnq.api.pro.domain.InboxQuery;
import com.vinhnq.api.pro.persistence.InboxRepository;
import com.vinhnq.api.pro.persistence.InboxRepository.Key;
import com.vinhnq.api.pro.persistence.PaymentRepository;
import com.vinhnq.api.pro.persistence.RequestRepository;
import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RbacPolicy;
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
 * pinned on top. Four reads per page: the keys, the orders and the requests of that page (no N+1), the counts.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ProInboxService {

	private final InboxRepository inbox;

	private final PaymentRepository payments;

	private final RequestRepository requests;

	@Transactional(readOnly = true)
	public InboxPage page(Actor actor, InboxQuery query) {
		RbacPolicy.require(actor, Permission.MEMBERS_APPROVE);
		List<Key> rows = inbox.page(query, query.size() + 1);
		boolean hasMore = rows.size() > query.size();
		List<Key> keys = hasMore ? rows.subList(0, query.size()) : rows;
		Map<Long, AdminOrder> orders = payments.adminByIds(ids(keys, "ORDER"))
			.stream()
			.collect(Collectors.toMap(o -> o.order().id(), Function.identity()));
		Map<Long, AdminRequest> asked = requests.adminByIds(ids(keys, "REQUEST"))
			.stream()
			.collect(Collectors.toMap(r -> r.request().id(), Function.identity()));
		List<InboxItem> items = keys.stream()
			.map(key -> new InboxItem(key.kind(), key.cursor().pinned(),
					"ORDER".equals(key.kind()) ? orders.get(key.id()) : null,
					"REQUEST".equals(key.kind()) ? asked.get(key.id()) : null))
			.toList();
		long[] counts = inbox.counts(query);
		return new InboxPage(items, hasMore ? keys.getLast().cursor().toString() : null, counts[0], counts[1]);
	}

	private static List<Long> ids(List<Key> keys, String kind) {
		return keys.stream().filter(key -> kind.equals(key.kind())).map(Key::id).toList();
	}

}
