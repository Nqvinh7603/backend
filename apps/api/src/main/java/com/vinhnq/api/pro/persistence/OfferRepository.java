package com.vinhnq.api.pro.persistence;

import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Who may see the Pro offer card on Today, and which offers they closed. Reads the activation funnel
 * ({@code funnel_event}) read-only, as plain SQL.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class OfferRepository {

	private final JdbcClient jdbc;

	/**
	 * Whether the member ever used a Pro trial, was shown a Pro lock (funnel {@code upsell_shown}) or opened checkout
	 * (any order, 16/12/2026: 26 free members had left checkout without buying and never saw the running offer).
	 */
	public boolean triedPro(long userId) {
		return jdbc.sql("""
				select exists (select 1 from pro_trial_use where user_id = :u)
				    or exists (select 1 from funnel_event where user_id = :u and event = 'upsell_shown')
				    or exists (select 1 from payment_order where user_id = :u)
				""")
			.param("u", userId)
			.query(Boolean.class)
			.single();
	}

	public boolean isDismissed(long userId, String key) {
		return jdbc.sql("select exists (select 1 from pro_offer_dismissal where user_id = :u and offer_key = :k)")
			.param("u", userId)
			.param("k", key)
			.query(Boolean.class)
			.single();
	}

	/** Idempotent. */
	public void dismiss(long userId, String key) {
		jdbc.sql("insert into pro_offer_dismissal (user_id, offer_key) values (:u, :k) on conflict do nothing")
			.param("u", userId)
			.param("k", key)
			.update();
	}

}
