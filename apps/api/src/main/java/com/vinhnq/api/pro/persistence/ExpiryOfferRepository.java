package com.vinhnq.api.pro.persistence;

import com.vinhnq.api.pro.domain.ExpiryOffer;
import java.time.Instant;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** The trial-expiry offer ({@link ExpiryOffer}): what a member had, and the window they already used. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ExpiryOfferRepository {

	private final JdbcClient jdbc;

	/** One query per member, on {@code entitlement_user_ix} and the payment_order user index. */
	public ExpiryOffer.Facts facts(long userId) {
		return jdbc.sql("""
				select exists (select 1 from payment_order o where o.user_id = :u and o.status = 'CONFIRMED')
				    or exists (select 1 from entitlement e where e.user_id = :u and e.source = 'PAYMENT') as ever_paid,
				  (select case when count(*) = 0 or bool_or(e.expires_at is null) then null else max(e.expires_at) end
				     from entitlement e where e.user_id = :u and e.revoked_at is null) as free_end,
				  (select x.expired_at from pro_expiry_offer x where x.user_id = :u) as used_from
				""")
			.param("u", userId)
			.query((rs, n) -> new ExpiryOffer.Facts(rs.getBoolean("ever_paid"), Rows.instant(rs, "free_end"),
					Rows.instant(rs, "used_from")))
			.single();
	}

	/** Stores the window as used (idempotent; the first window stays). */
	public void use(long userId, Instant expiredAt) {
		jdbc.sql("insert into pro_expiry_offer (user_id, expired_at) values (:u, :e) on conflict do nothing")
			.param("u", userId)
			.param("e", Rows.ts(expiredAt))
			.update();
	}

	public void linkOrder(long userId, long orderId) {
		jdbc.sql("update pro_expiry_offer set order_id = :o where user_id = :u")
			.param("u", userId)
			.param("o", orderId)
			.update();
	}

	/** Marks the offer mail of this window sent; false when it already was (another replica, an earlier run). */
	public boolean markMailed(long userId, Instant expiredAt, Instant at) {
		return jdbc.sql("""
				update pro_expiry_offer set mailed_at = :at
				where user_id = :u and expired_at = :e and mailed_at is null
				""")
			.param("u", userId)
			.param("e", Rows.ts(expiredAt))
			.param("at", Rows.ts(at))
			.update() == 1;
	}

	public void unmarkMailed(long userId) {
		jdbc.sql("update pro_expiry_offer set mailed_at = null where user_id = :u").param("u", userId).update();
	}

	/**
	 * Members whose last unrevoked grant ended in [{@code from}, {@code to}) and who may get the offer mail: never paid,
	 * every grant has an end, no offer mail yet. The offer itself is checked again per member
	 * ({@link ExpiryOffer#evaluate}).
	 */
	public List<Long> recentlyExpired(Instant from, Instant to, int limit) {
		return jdbc.sql("""
				select e.user_id
				from entitlement e
				where e.revoked_at is null
				group by e.user_id
				having bool_and(e.expires_at is not null) and max(e.expires_at) >= :from and max(e.expires_at) < :to
				   and not exists (select 1 from pro_expiry_offer x where x.user_id = e.user_id and x.mailed_at is not null)
				   and not bool_or(e.source = 'PAYMENT')
				   and not exists (select 1 from payment_order o where o.user_id = e.user_id and o.status = 'CONFIRMED')
				order by max(e.expires_at)
				limit :limit
				""")
			.param("from", Rows.ts(from))
			.param("to", Rows.ts(to))
			.param("limit", limit)
			.query(Long.class)
			.list();
	}

	/** Offer mails sent since {@code since} (the daily allowance). */
	public long mailedSince(Instant since) {
		return jdbc.sql("select count(*) from pro_expiry_offer where mailed_at >= :s")
			.param("s", Rows.ts(since))
			.query(Long.class)
			.single();
	}

}
