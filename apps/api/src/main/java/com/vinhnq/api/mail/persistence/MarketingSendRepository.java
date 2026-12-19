package com.vinhnq.api.mail.persistence;

import com.vinhnq.api.mail.domain.MarketingCap;
import java.sql.Timestamp;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** The marketing_send ledger behind the monthly marketing-mail cap. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class MarketingSendRepository {

	private final JdbcClient jdbc;

	/**
	 * Records one marketing mail to {@code userId} unless they already had {@code cap} since {@code since}. A per-user
	 * advisory lock (held to the end of the transaction) makes the count-then-insert exact under concurrent senders.
	 *
	 * @return whether the mail may be queued
	 */
	public boolean claim(long userId, String kind, Long campaignId, Instant since, int cap) {
		jdbc.sql("select 1 from (select pg_advisory_xact_lock(hashtext('marketing-mail'), hashtext(cast(:u as text)))) l")
			.param("u", userId)
			.query(Integer.class)
			.single();
		return jdbc.sql("""
				insert into marketing_send (user_id, kind, campaign_id)
				select :u, :kind, :campaign
				where :kind = :uncapped
				   or (select count(*) from marketing_send
				       where user_id = :u and queued_at >= :since and kind <> :uncapped) < :cap
				""")
			.param("uncapped", MarketingCap.UNCAPPED_KIND)
			.param("u", userId)
			.param("kind", kind)
			.param("campaign", campaignId, java.sql.Types.BIGINT)
			.param("since", Timestamp.from(since))
			.param("cap", cap)
			.update() == 1;
	}

	public long countSince(long userId, Instant since) {
		return jdbc.sql("""
				select count(*) from marketing_send where user_id = :u and queued_at >= :since and kind <> :uncapped
				""")
			.param("uncapped", MarketingCap.UNCAPPED_KIND)
			.param("u", userId)
			.param("since", Timestamp.from(since))
			.query(Long.class)
			.single();
	}

}
