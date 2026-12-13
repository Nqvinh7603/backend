package com.vinhnq.api.pro.persistence;

import com.vinhnq.api.pro.domain.AdminOrder;
import com.vinhnq.api.pro.domain.IntentStage;
import com.vinhnq.api.pro.domain.MaxCredit;
import com.vinhnq.api.pro.domain.OrderStatus;
import com.vinhnq.api.pro.domain.PaymentOrder;
import com.vinhnq.api.pro.domain.Plan;
import com.vinhnq.api.pro.domain.PlanTier;
import com.vinhnq.api.pro.domain.ProCombo;
import com.vinhnq.api.pro.domain.Promo;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Plans, the launch promo and payment orders. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class PaymentRepository {

	private static final String COLUMNS = "x.id, x.code, x.user_id, x.plan_code, x.amount_vnd, x.regular_vnd, x.months, x.promo, x.status, x.created_at, x.expires_at, x.claimed_at, x.confirmed_at, x.confirmed_by, x.cancelled_at, x.cancel_reason, x.provider_ref, x.voucher_code, x.bonus_months, x.days, x.tier, x.lifetime_discount, x.notebook, x.credit_vnd, x.credit_days, x.credit_entitlements, x.credit_order_id";

	private final JdbcClient jdbc;

	// --- plans and promo ------------------------------------------------------------------------------------

	private static final String PLAN_COLUMNS = "code, name_vi, name_en, price_vnd, months, days, active, lifetime, available_from, next_price_vnd, next_price_from, tier, notebook";

	/** Every plan (inactive too) as priced at {@code at}. */
	public List<Plan> plans(Instant at) {
		return jdbc.sql("select " + PLAN_COLUMNS + " from pro_plan order by sort_order, code")
			.query(PaymentRepository::plan)
			.list()
			.stream()
			.map(p -> p.asOf(at))
			.toList();
	}

	/** One plan as priced at {@code at}. */
	public Optional<Plan> plan(String code, Instant at) {
		return jdbc.sql("select " + PLAN_COLUMNS + " from pro_plan where code = :code")
			.param("code", code)
			.query(PaymentRepository::plan)
			.optional()
			.map(p -> p.asOf(at));
	}

	/**
	 * The admin's price is the price from {@code now}: a scheduled price already in force is folded in (cleared), one
	 * still ahead is kept.
	 */
	public boolean updatePlan(String code, String nameVi, String nameEn, int priceVnd, int months, boolean active,
			long by, Instant now) {
		return jdbc.sql("""
				update pro_plan set name_vi = :nameVi, name_en = :nameEn, price_vnd = :price, months = :months,
				  active = :active, updated_at = now(), updated_by = :by,
				  next_price_vnd = case when next_price_from <= :now then null else next_price_vnd end,
				  next_price_from = case when next_price_from <= :now then null else next_price_from end
				where code = :code
				""")
			.param("now", Rows.ts(now))
			.param("nameVi", nameVi)
			.param("nameEn", nameEn)
			.param("price", priceVnd)
			.param("months", months)
			.param("active", active)
			.param("by", by)
			.param("code", code)
			.update() == 1;
	}

	/** The promo with the number of confirmed promo orders on its plan. */
	public Promo promo() {
		return jdbc.sql("""
				select p.plan_code, p.price_vnd, p.cap, p.starts_on, p.ends_on, p.active,
				  (select count(*) from payment_order o where o.promo and o.status = 'CONFIRMED' and o.plan_code = p.plan_code) as confirmed
				from pro_promo p where p.id = 1
				""")
			.query((rs, n) -> new Promo(rs.getString("plan_code"), rs.getInt("price_vnd"), rs.getInt("cap"),
					Rows.date(rs, "starts_on"), Rows.date(rs, "ends_on"), rs.getBoolean("active"), rs.getInt("confirmed")))
			.single();
	}

	/** Locks the promo row so concurrent orders cannot overshoot the cap check. */
	public void lockPromo() {
		jdbc.sql("select 1 from pro_promo where id = 1 for update").query((rs, n) -> 1).list();
	}

	public void updatePromo(String planCode, int priceVnd, int cap, LocalDate startsOn, LocalDate endsOn, boolean active,
			long by) {
		jdbc.sql("""
				update pro_promo set plan_code = :plan, price_vnd = :price, cap = :cap, starts_on = cast(:startsOn as date),
				  ends_on = cast(:endsOn as date),
				  active = :active, updated_at = now(), updated_by = :by
				where id = 1
				""")
			.param("plan", planCode)
			.param("price", priceVnd)
			.param("cap", cap)
			.param("startsOn", startsOn)
			.param("endsOn", endsOn)
			.param("active", active)
			.param("by", by)
			.update();
	}

	// --- orders ---------------------------------------------------------------------------------------------

	/** @return false when the code is taken (caller retries with another code) */
	public Optional<Long> insertOrder(String code, long userId, String planCode, int amountVnd, int regularVnd,
			int months, int days, boolean promo, Instant expiresAt, String voucherCode, PlanTier tier,
			boolean lifetimeDiscount) {
		return insertOrder(code, userId, planCode, amountVnd, regularVnd, months, days, promo, expiresAt, voucherCode,
				tier, lifetimeDiscount, null);
	}

	/** {@code notebook}: the plan's notebook (null for Pro / Max); such an order is stored with tier PRO (V52). */
	public Optional<Long> insertOrder(String code, long userId, String planCode, int amountVnd, int regularVnd,
			int months, int days, boolean promo, Instant expiresAt, String voucherCode, PlanTier tier,
			boolean lifetimeDiscount, String notebook) {
		return insertOrder(code, userId, planCode, amountVnd, regularVnd, months, days, promo, expiresAt, voucherCode,
				tier, lifetimeDiscount, notebook, 0, 0, List.of());
	}

	/** {@code creditVnd} / {@code creditDays} / {@code creditEntitlements}: a Max order's upgrade credit. */
	public Optional<Long> insertOrder(String code, long userId, String planCode, int amountVnd, int regularVnd,
			int months, int days, boolean promo, Instant expiresAt, String voucherCode, PlanTier tier,
			boolean lifetimeDiscount, String notebook, int creditVnd, long creditDays, List<Long> creditEntitlements) {
		return insertOrder(code, userId, planCode, amountVnd, regularVnd, months, days, promo, expiresAt, voucherCode,
				tier, lifetimeDiscount, notebook, creditVnd, creditDays, creditEntitlements, null);
	}

	/** {@code creditOrderId}: the PRO_7D order whose price came off this one ({@code WeekUpgrade}), null = none. */
	public Optional<Long> insertOrder(String code, long userId, String planCode, int amountVnd, int regularVnd,
			int months, int days, boolean promo, Instant expiresAt, String voucherCode, PlanTier tier,
			boolean lifetimeDiscount, String notebook, int creditVnd, long creditDays, List<Long> creditEntitlements,
			Long creditOrderId) {
		return jdbc.sql("""
				insert into payment_order (code, user_id, plan_code, amount_vnd, regular_vnd, months, days, promo,
				                           expires_at, voucher_code, tier, lifetime_discount, notebook, credit_vnd,
				                           credit_days, credit_entitlements, credit_order_id)
				values (:code, :userId, :plan, :amount, :regular, :months, :days, :promo, :expiresAt, :voucher,
				        :tier, :lifetimeDiscount, :notebook, :creditVnd, :creditDays,
				        cast(nullif(cast(:credited as varchar), '') as bigint[]), :creditOrder)
				on conflict (code) do nothing returning id
				""")
			.param("creditOrder", creditOrderId)
			.param("creditVnd", creditVnd)
			.param("creditDays", (int) creditDays)
			.param("credited", creditEntitlements.isEmpty() ? ""
					: "{" + String.join(",", creditEntitlements.stream().map(String::valueOf).toList()) + "}")
			.param("code", code)
			.param("userId", userId)
			.param("plan", planCode)
			.param("amount", amountVnd)
			.param("regular", regularVnd)
			.param("months", months)
			.param("days", days)
			.param("promo", promo)
			.param("expiresAt", Rows.ts(expiresAt))
			.param("voucher", voucherCode)
			.param("tier", tier.name())
			.param("lifetimeDiscount", lifetimeDiscount)
			.param("notebook", notebook)
			.query(Long.class)
			.optional();
	}

	/**
	 * The member's own order history, newest first: paid, open and really cancelled orders. Orders that never meant
	 * anything to them are left out: replaced at checkout (switched plan / voucher), EXPIRED, or PENDING past expiry.
	 */
	public List<PaymentOrder> historyFor(long userId, Instant now, int limit) {
		return jdbc.sql("select " + COLUMNS + " from payment_order x where x.user_id = :userId"
				+ " and x.status <> 'EXPIRED' and not (x.status = 'CANCELLED' and x.cancel_reason = 'replaced')"
				+ " and not (x.status = 'PENDING' and x.expires_at <= :now) order by x.created_at desc, x.id desc limit :limit")
			.param("userId", userId)
			.param("now", Rows.ts(now))
			.param("limit", limit)
			.query(PaymentRepository::order)
			.list();
	}

	public Optional<PaymentOrder> openFor(long userId) {
		return jdbc.sql("select " + COLUMNS + " from payment_order x where x.user_id = :userId and x.status in ('PENDING', 'PAID_CLAIMED')")
			.param("userId", userId)
			.query(PaymentRepository::order)
			.optional();
	}

	public Optional<PaymentOrder> findByCode(String code) {
		return jdbc.sql("select " + COLUMNS + " from payment_order x where x.code = :code")
			.param("code", code)
			.query(PaymentRepository::order)
			.optional();
	}

	public Optional<PaymentOrder> lockByCode(String code) {
		return jdbc.sql("select " + COLUMNS + " from payment_order x where x.code = :code for update")
			.param("code", code)
			.query(PaymentRepository::order)
			.optional();
	}

	public boolean claim(long id, Instant at) {
		return jdbc.sql("update payment_order set status = 'PAID_CLAIMED', claimed_at = :at where id = :id and status = 'PENDING'")
			.param("at", Rows.ts(at))
			.param("id", id)
			.update() == 1;
	}

	public boolean cancel(long id, Long by, String reason, Instant at) {
		return jdbc.sql("""
				update payment_order set status = 'CANCELLED', cancelled_at = :at, cancelled_by = cast(:by as bigint),
				  cancel_reason = cast(:reason as varchar)
				where id = :id and status in ('PENDING', 'PAID_CLAIMED')
				""")
			.param("at", Rows.ts(at))
			.param("by", by)
			.param("reason", reason)
			.param("id", id)
			.update() == 1;
	}

	/**
	 * The member switched plans and back: the order of that plan replaced a moment ago (same price and voucher, not
	 * yet expired) opens again, so its memo code and QR stay the ones the member may already have scanned.
	 */
	public Optional<String> reopenReplaced(long userId, String planCode, int amountVnd, String voucherCode, Instant now) {
		return reopenReplaced(userId, planCode, amountVnd, voucherCode, 0, now);
	}

	/** Like {@link #reopenReplaced(long, String, int, String, Instant)}, with the same upgrade credit too. */
	public Optional<String> reopenReplaced(long userId, String planCode, int amountVnd, String voucherCode,
			int creditVnd, Instant now) {
		return jdbc.sql("""
				update payment_order set status = 'PENDING', cancelled_at = null, cancelled_by = null, cancel_reason = null
				where id = (select id from payment_order
				            where user_id = :userId and plan_code = :plan and amount_vnd = :amount
				              and credit_vnd = :creditVnd
				              and voucher_code is not distinct from cast(:voucher as varchar)
				              and status = 'CANCELLED' and cancel_reason = 'replaced' and expires_at > :now
				            order by id desc limit 1)
				returning code
				""")
			.param("userId", userId)
			.param("plan", planCode)
			.param("amount", amountVnd)
			.param("voucher", voucherCode)
			.param("creditVnd", creditVnd)
			.param("now", Rows.ts(now))
			.query(String.class)
			.optional();
	}

	/** Open (or expired: money may arrive late) → CONFIRMED. */
	/**
	 * @param paidLate also a CANCELLED order (money already received for it); its cancelled_at / cancel_reason stay
	 * as history
	 */
	public boolean confirm(long id, Long by, String providerRef, Instant at, boolean paidLate) {
		return jdbc.sql("""
				update payment_order set status = 'CONFIRMED', confirmed_at = :at, confirmed_by = cast(:by as bigint),
				  provider_ref = cast(:ref as varchar)
				where id = :id and (status in ('PENDING', 'PAID_CLAIMED', 'EXPIRED') or (:late and status = 'CANCELLED'))
				""")
			.param("at", Rows.ts(at))
			.param("by", by)
			.param("ref", providerRef)
			.param("id", id)
			.param("late", paidLate)
			.update() == 1;
	}

	/**
	 * Codes of the member's other CONFIRMED orders created within {@code window} of {@code createdAt}, when one of the
	 * two was paid late ({@code late}: this one; for the other: it had been cancelled / replaced, or was paid after
	 * its expiry). Buying 7 days and then 3 months on purpose (both paid in time) is not a double payment.
	 */
	public List<String> otherPaidNear(long userId, long orderId, Instant createdAt, java.time.Duration window,
			boolean late) {
		return jdbc.sql("""
				select code from payment_order
				where user_id = :user and id <> :id and status = 'CONFIRMED'
				  and created_at between :from and :to
				  and (:late or cancelled_at is not null or confirmed_at > expires_at)
				order by id
				""")
			.param("late", late)
			.param("user", userId)
			.param("id", orderId)
			.param("from", Rows.ts(createdAt.minus(window)))
			.param("to", Rows.ts(createdAt.plus(window)))
			.query(String.class)
			.list();
	}

	/** Marks the launch bonus on a confirmed order; false when it was already marked (the grant ran before). */
	public boolean markBonus(long id, int months) {
		return jdbc.sql("update payment_order set bonus_months = :months where id = :id and bonus_months = 0 and status = 'CONFIRMED'")
			.param("months", months)
			.param("id", id)
			.update() == 1;
	}

	/**
	 * Confirmed orders of {@code planCode} paid (claimed, else confirmed) in [from, until) without a bonus yet, oldest
	 * first.
	 */
	public List<PaymentOrder> missingBonus(String planCode, Instant from, Instant until) {
		return jdbc.sql("select " + COLUMNS + " from payment_order x where x.plan_code = :plan and x.status = 'CONFIRMED'"
				+ " and x.bonus_months = 0 and least(coalesce(x.claimed_at, x.confirmed_at), x.confirmed_at) >= :from"
				+ " and least(coalesce(x.claimed_at, x.confirmed_at), x.confirmed_at) < :until order by x.confirmed_at, x.id")
			.param("plan", planCode)
			.param("from", Rows.ts(from))
			.param("until", Rows.ts(until))
			.query(PaymentRepository::order)
			.list();
	}

	public Optional<PaymentOrder> findByProviderRef(String providerRef) {
		return jdbc.sql("select " + COLUMNS + " from payment_order x where x.provider_ref = :ref")
			.param("ref", providerRef)
			.query(PaymentRepository::order)
			.optional();
	}

	public int expireDue(Instant now) {
		return jdbc.sql("update payment_order set status = 'EXPIRED' where status = 'PENDING' and expires_at <= :now")
			.param("now", Rows.ts(now))
			.update();
	}

	/** PAID_CLAIMED longer than the reminder age and not yet in a digest. */
	public List<AdminOrder> staleClaims(Instant claimedBefore, int limit) {
		return jdbc.sql("select " + COLUMNS + ", " + Rows.USER_COLUMNS + ", x.nudged_at, i.intent_rank from payment_order x" + Rows.BUYER_JOIN + IntentSql.JOIN
				+ " where x.status = 'PAID_CLAIMED' and x.claimed_at <= :before and x.reminded_at is null order by x.id limit :limit")
			.param("before", Rows.ts(claimedBefore))
			.param("limit", limit)
			.query(PaymentRepository::adminOrder)
			.list();
	}

	public void markReminded(List<Long> ids, Instant at) {
		if (!ids.isEmpty()) {
			jdbc.sql("update payment_order set reminded_at = :at where id in (:ids)")
				.param("at", Rows.ts(at))
				.param("ids", ids)
				.update();
		}
	}

	public List<AdminOrder> page(OrderStatus status, String q, Long before, int limit) {
		return jdbc.sql("select " + COLUMNS + ", " + Rows.USER_COLUMNS + ", x.nudged_at, i.intent_rank from payment_order x" + Rows.BUYER_JOIN + IntentSql.JOIN
				+ " where (cast(:status as varchar) is null or x.status = cast(:status as varchar))"
				+ " and (cast(:before as bigint) is null or x.id < cast(:before as bigint))"
				+ " and (cast(:q as varchar) is null or lower(u.email) like cast(:q as varchar) or x.code = upper(cast(:raw as varchar)))"
				+ " order by x.id desc limit :limit")
			.param("status", status == null ? null : status.name())
			.param("before", before)
			.param("q", Rows.like(q))
			.param("raw", q == null ? null : q.strip())
			.param("limit", limit)
			.query(PaymentRepository::adminOrder)
			.list();
	}

	/** Admin rows of these orders (any order; the caller sorts). */
	public List<AdminOrder> adminByIds(List<Long> ids) {
		if (ids.isEmpty()) {
			return List.of();
		}
		return jdbc.sql("select " + COLUMNS + ", " + Rows.USER_COLUMNS + ", x.nudged_at, i.intent_rank from payment_order x" + Rows.BUYER_JOIN + IntentSql.JOIN
				+ " where x.id in (:ids)")
			.param("ids", ids)
			.query(PaymentRepository::adminOrder)
			.list();
	}

	static Plan plan(ResultSet rs, int n) throws SQLException {
		String notebook = rs.getString("notebook");
		// A notebook plan's available_from only hides it from older images (V52): this image ignores it. The combo (V59)
		// keeps its own: it goes on sale with the 13/12/2026 prices.
		String code = rs.getString("code");
		return new Plan(code, rs.getString("name_vi"), rs.getString("name_en"), rs.getInt("price_vnd"),
				rs.getInt("months"), rs.getInt("days"), rs.getBoolean("active"), rs.getBoolean("lifetime"),
				notebook == null || ProCombo.is(code) ? Rows.instant(rs, "available_from") : null,
				(Integer) rs.getObject("next_price_vnd"), Rows.instant(rs, "next_price_from"),
				PlanTier.of(rs.getString("tier")), notebook);
	}

	/** An admin row: the order, its buyer and when an admin nudged it (null = never). */
	static AdminOrder adminOrder(ResultSet rs, int n) throws SQLException {
		return new AdminOrder(order(rs, n), Rows.user(rs), Rows.instant(rs, "nudged_at"), IntentStage.ofRank(rs.getInt("intent_rank")));
	}

	/**
	 * Marks a PENDING order as nudged by an admin, once: false when it is no longer PENDING or was nudged before
	 * (the caller holds the row lock from {@link #lockByCode}).
	 */
	public boolean markNudged(long id, Instant at) {
		return jdbc.sql("update payment_order set nudged_at = :at where id = :id and status = 'PENDING' and nudged_at is null")
			.param("at", Rows.ts(at))
			.param("id", id)
			.update() == 1;
	}

	/**
	 * The member's PRO_7D order that may still be credited to an upgrade ({@code WeekUpgrade}): CONFIRMED after
	 * {@code since}, paid something, and not used by a CONFIRMED or PAID_CLAIMED order yet. The latest one.
	 */
	public Optional<com.vinhnq.api.pro.domain.WeekUpgrade> weekUpgrade(long userId, Instant since) {
		return jdbc.sql("""
				select w.id, w.code, w.amount_vnd, w.confirmed_at from payment_order w
				where w.user_id = :userId and w.plan_code = :plan and w.status = 'CONFIRMED' and w.amount_vnd > 0
				  and w.confirmed_at > :since
				  and not exists (select 1 from payment_order x where x.credit_order_id = w.id
				                  and x.status in ('CONFIRMED', 'PAID_CLAIMED'))
				order by w.confirmed_at desc limit 1
				""")
			.param("userId", userId)
			.param("plan", com.vinhnq.api.pro.domain.WeekUpgrade.WEEK_PLAN)
			.param("since", Rows.ts(since))
			.query((rs, n) -> new com.vinhnq.api.pro.domain.WeekUpgrade(rs.getLong("id"), rs.getString("code"),
					rs.getInt("amount_vnd"),
					Rows.instant(rs, "confirmed_at").plus(com.vinhnq.api.pro.domain.WeekUpgrade.WINDOW)))
			.optional();
	}

	/** Whether the member ever had an order confirmed (any plan). */
	public boolean hasPaid(long userId) {
		return jdbc.sql("select exists (select 1 from payment_order where user_id = :userId and status = 'CONFIRMED')")
			.param("userId", userId)
			.query(Boolean.class)
			.single();
	}

	static PaymentOrder order(ResultSet rs, int n) throws SQLException {
		return new PaymentOrder(rs.getLong("id"), rs.getString("code"), rs.getLong("user_id"), rs.getString("plan_code"),
				rs.getInt("amount_vnd"), rs.getInt("regular_vnd"), rs.getInt("months"), rs.getBoolean("promo"),
				OrderStatus.valueOf(rs.getString("status")), Rows.instant(rs, "created_at"),
				Rows.instant(rs, "expires_at"), Rows.instant(rs, "claimed_at"), Rows.instant(rs, "confirmed_at"),
				Rows.nullableLong(rs, "confirmed_by"), Rows.instant(rs, "cancelled_at"), rs.getString("cancel_reason"),
				rs.getString("provider_ref"), rs.getString("voucher_code"), rs.getInt("bonus_months"), rs.getInt("days"),
				PlanTier.of(rs.getString("tier")), rs.getBoolean("lifetime_discount"), rs.getString("notebook"),
				rs.getInt("credit_vnd"), rs.getInt("credit_days"), longs(rs.getArray("credit_entitlements")),
				Rows.nullableLong(rs, "credit_order_id"));
	}

	private static List<Long> longs(java.sql.Array array) throws SQLException {
		if (array == null) {
			return List.of();
		}
		Object[] values = (Object[]) array.getArray();
		List<Long> out = new java.util.ArrayList<>(values.length);
		for (Object v : values) {
			out.add(((Number) v).longValue());
		}
		return out;
	}

	/**
	 * The member's CONFIRMED Pro orders among {@code ids} that may be credited to Max ({@code MaxCredit}): Pro time
	 * plans and the Pro + notebooks combo (no notebook plan, no lifetime plan), by id. A combo counts for its Pro
	 * portion only ({@link MaxCredit.PaidPro#comboShare}), split with the given list prices.
	 */
	public java.util.Map<Long, MaxCredit.PaidPro> paidPro(long userId, List<Long> ids, int comboProListVnd,
			int comboNotebooksListVnd) {
		java.util.Map<Long, MaxCredit.PaidPro> out = new java.util.HashMap<>();
		if (ids.isEmpty()) {
			return out;
		}
		jdbc.sql("""
				select o.id, o.code, o.amount_vnd, o.months, o.days, o.plan_code = :combo as combo from payment_order o
				left join pro_plan p on p.code = o.plan_code
				where o.user_id = :userId and o.id in (:ids) and o.status = 'CONFIRMED' and o.tier = 'PRO'
				  and (o.notebook is null or o.plan_code = :combo) and coalesce(p.lifetime, false) = false
				""")
			.param("userId", userId)
			.param("ids", ids)
			.param("combo", ProCombo.CODE)
			.query((org.springframework.jdbc.core.RowCallbackHandler) rs -> out.put(rs.getLong("id"),
					rs.getBoolean("combo")
							? MaxCredit.PaidPro.combo(rs.getLong("id"), rs.getString("code"), rs.getInt("amount_vnd"),
									rs.getInt("months"), rs.getInt("days"), comboProListVnd, comboNotebooksListVnd)
							: new MaxCredit.PaidPro(rs.getLong("id"), rs.getString("code"), rs.getInt("amount_vnd"),
									rs.getInt("months"), rs.getInt("days"))));
		return out;
	}

}
