package com.vinhnq.api.pro.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.pro.domain.Voucher;
import com.vinhnq.api.pro.persistence.PaymentRepository;
import com.vinhnq.api.pro.persistence.VoucherRepository;
import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RbacPolicy;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.domain.PageResult;
import java.time.Instant;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Admin side of voucher codes (Thanh toán → Mã giảm giá): list, create, deactivate. Checkout is PaymentService. */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class VoucherService {

	private final VoucherRepository vouchers;

	private final PaymentRepository payments;

	private final AuditService audit;

	public record NewVoucher(String code, Integer percentOff, Integer amountOffVnd, List<String> planCodes,
			Instant startsAt, Instant endsAt, Integer maxRedemptions, Integer perUserLimit) {
	}

	@Transactional(readOnly = true)
	public PageResult<Voucher> list(Actor actor, int page, int size) {
		RbacPolicy.require(actor, Permission.MEMBERS_APPROVE);
		return new PageResult<>(vouchers.page(PageResult.offset(page, size), size), page, size, vouchers.count());
	}

	/** @throws ConflictException when the code exists (also a deactivated one: codes are never reused) */
	@Transactional
	public Voucher create(Actor actor, NewVoucher input) {
		RbacPolicy.require(actor, Permission.MEMBERS_APPROVE);
		String code = Voucher.normalize(input.code());
		int perUser = input.perUserLimit() == null ? 1 : input.perUserLimit();
		Voucher.validate(code, input.percentOff(), input.amountOffVnd(), input.startsAt(), input.endsAt(),
				input.maxRedemptions(), perUser);
		List<String> plans = plans(input.planCodes());
		long id = vouchers.insert(code, input.percentOff(), input.amountOffVnd(), plans, input.startsAt(),
				input.endsAt(), input.maxRedemptions(), perUser, actor.userId())
			.orElseThrow(() -> new ConflictException("Voucher " + code + " already exists"));
		Map<String, Object> detail = new HashMap<>();
		detail.put("code", code);
		detail.put(input.percentOff() != null ? "percentOff" : "amountOffVnd",
				input.percentOff() != null ? input.percentOff() : input.amountOffVnd());
		if (plans != null) {
			detail.put("plans", String.join(",", plans));
		}
		audit.record(actor.userId(), "pro.voucher.create", "pro_voucher:" + id, detail);
		return vouchers.findById(id).orElseThrow();
	}

	/** Idempotent. Open orders already priced with it keep their price. */
	@Transactional
	public Voucher deactivate(Actor actor, long id) {
		RbacPolicy.require(actor, Permission.MEMBERS_APPROVE);
		if (!vouchers.deactivate(id)) {
			throw new NotFoundException("No voucher " + id);
		}
		audit.record(actor.userId(), "pro.voucher.deactivate", "pro_voucher:" + id, Map.of());
		return vouchers.findById(id).orElseThrow();
	}

	/** Null or empty = every plan; otherwise known plan codes, deduplicated. */
	private List<String> plans(List<String> raw) {
		if (raw == null || raw.isEmpty()) {
			return null;
		}
		LinkedHashSet<String> codes = new LinkedHashSet<>();
		for (String value : raw) {
			String code = value == null ? "" : value.strip().toUpperCase(Locale.ROOT);
			if (payments.plan(code, java.time.Instant.now()).isEmpty()) {
				throw new InvalidInputException("Unknown plan " + value);
			}
			codes.add(code);
		}
		return List.copyOf(codes);
	}

}
