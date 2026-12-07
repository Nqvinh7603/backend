package com.vinhnq.api.pro.persistence;

import com.vinhnq.api.pro.domain.UserRef;
import com.vinhnq.api.pro.domain.Voucher;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Voucher codes; redemptions are counted from confirmed orders (payment_order_voucher_ix). */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class VoucherRepository {

	private static final String SELECT = """
			select v.id, v.code, v.percent_off, v.amount_off_vnd, v.plan_codes, v.starts_at, v.ends_at,
			       v.max_redemptions, v.per_user_limit, v.active, v.created_at,
			       u.id as u_id, u.email as u_email, u.name as u_name, u.avatar_url as u_avatar, ur.rank as u_rank,
			       (select count(*) from payment_order o where o.voucher_code = v.code and o.status = 'CONFIRMED')
			           as redemptions
			from pro_voucher v
			left join app_user u on u.id = v.created_by
			left join role ur on ur.id = u.role_id
			""";

	private final JdbcClient jdbc;

	public Optional<Voucher> findByCode(String code) {
		return jdbc.sql(SELECT + " where v.code = :code").param("code", code).query(VoucherRepository::voucher).optional();
	}

	public Optional<Voucher> findById(long id) {
		return jdbc.sql(SELECT + " where v.id = :id").param("id", id).query(VoucherRepository::voucher).optional();
	}

	/** Row lock for the rest of the transaction, so concurrent orders cannot overshoot max_redemptions checks. */
	public void lock(String code) {
		jdbc.sql("select 1 from pro_voucher where code = :code for update").param("code", code).query((rs, n) -> 1).list();
	}

	/** Confirmed orders of this member priced with {@code code}. */
	public int userRedemptions(String code, long userId) {
		return jdbc.sql("""
				select count(*) from payment_order
				where voucher_code = :code and user_id = :userId and status = 'CONFIRMED'
				""")
			.param("code", code)
			.param("userId", userId)
			.query(Integer.class)
			.single();
	}

	/**
	 * Records one checkout voucher check and returns how many this member made since {@code since}, this one
	 * included. A per-user advisory lock keeps the count exact under concurrent requests.
	 */
	public long recordCheck(long userId, Instant since) {
		jdbc.sql("select 1 from (select pg_advisory_xact_lock(hashtext('voucher-check'), hashtext(cast(:u as text)))) l")
			.param("u", userId)
			.query(Integer.class)
			.single();
		jdbc.sql("insert into pro_voucher_check (user_id) values (:u)").param("u", userId).update();
		return jdbc.sql("select count(*) from pro_voucher_check where user_id = :u and checked_at > :since")
			.param("u", userId)
			.param("since", Rows.ts(since))
			.query(Long.class)
			.single();
	}

	public int purgeChecks(Instant before) {
		return jdbc.sql("delete from pro_voucher_check where checked_at < :before").param("before", Rows.ts(before)).update();
	}

	/** Newest first (id), {@code limit} rows after skipping {@code offset}. */
	public List<Voucher> page(long offset, int limit) {
		return jdbc.sql(SELECT + " order by v.id desc offset :offset limit :limit")
			.param("offset", offset)
			.param("limit", limit)
			.query(VoucherRepository::voucher)
			.list();
	}

	public long count() {
		return jdbc.sql("select count(*) from pro_voucher").query(Long.class).single();
	}

	/** @return the new id, or empty when the code exists */
	public Optional<Long> insert(String code, Integer percentOff, Integer amountOffVnd, List<String> planCodes,
			Instant startsAt, Instant endsAt, Integer maxRedemptions, int perUserLimit, long createdBy) {
		return jdbc.sql("""
				insert into pro_voucher (code, percent_off, amount_off_vnd, plan_codes, starts_at, ends_at,
				                         max_redemptions, per_user_limit, created_by)
				values (:code, :percent, :amount, :plans, :startsAt, :endsAt, :max, :perUser, :by)
				on conflict (code) do nothing returning id
				""")
			.param("code", code)
			.param("percent", percentOff)
			.param("amount", amountOffVnd)
			.param("plans", planCodes == null ? null : String.join(",", planCodes))
			.param("startsAt", Rows.ts(startsAt))
			.param("endsAt", Rows.ts(endsAt))
			.param("max", maxRedemptions)
			.param("perUser", perUserLimit)
			.param("by", createdBy)
			.query(Long.class)
			.optional();
	}

	public boolean deactivate(long id) {
		return jdbc.sql("update pro_voucher set active = false where id = :id").param("id", id).update() == 1;
	}

	private static Voucher voucher(ResultSet rs, int n) throws SQLException {
		String plans = rs.getString("plan_codes");
		UserRef creator = rs.getObject("u_id") == null ? null : Rows.user(rs);
		return new Voucher(rs.getLong("id"), rs.getString("code"), (Integer) rs.getObject("percent_off"),
				(Integer) rs.getObject("amount_off_vnd"), plans == null ? null : Arrays.asList(plans.split(",")),
				Rows.instant(rs, "starts_at"), Rows.instant(rs, "ends_at"), (Integer) rs.getObject("max_redemptions"),
				rs.getInt("per_user_limit"), rs.getBoolean("active"), Rows.instant(rs, "created_at"), creator,
				rs.getInt("redemptions"));
	}

}
