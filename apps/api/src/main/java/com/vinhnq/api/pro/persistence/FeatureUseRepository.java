package com.vinhnq.api.pro.persistence;

import com.vinhnq.api.pro.domain.Feature;
import java.time.Instant;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Max-only items a member started (feature_use): how they were opened, and how many trials they spent. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class FeatureUseRepository {

	/** How the member first opened an item: a trial, with Max, or as staff. */
	public enum Via {

		TRIAL, MAX, STAFF

	}

	private final JdbcClient jdbc;

	public Optional<Via> via(long userId, Feature feature, String item) {
		return jdbc.sql("select via from feature_use where user_id = :u and feature = :f and item = :i")
			.param("u", userId)
			.param("f", feature.name())
			.param("i", item)
			.query((rs, n) -> Via.valueOf(rs.getString("via")))
			.optional();
	}

	public int trialsUsed(long userId, Feature feature) {
		return jdbc.sql("select count(*) from feature_use where user_id = :u and feature = :f and via = 'TRIAL'")
			.param("u", userId)
			.param("f", feature.name())
			.query(Integer.class)
			.single();
	}

	/** Records the first start (a second one for the same item changes nothing). */
	public void start(long userId, Feature feature, String item, Via via, Instant at) {
		jdbc.sql("""
				insert into feature_use (user_id, feature, item, via, started_at, updated_at)
				values (:u, :f, :i, :via, :at, :at) on conflict do nothing
				""")
			.param("u", userId)
			.param("f", feature.name())
			.param("i", item)
			.param("via", via.name())
			.param("at", Rows.ts(at))
			.update();
	}

	/** An item opened with Max (now over) is continued as a trial. */
	public void convertToTrial(long userId, Feature feature, String item, Instant at) {
		jdbc.sql("""
				update feature_use set via = 'TRIAL', updated_at = :at
				where user_id = :u and feature = :f and item = :i and via <> 'TRIAL'
				""")
			.param("u", userId)
			.param("f", feature.name())
			.param("i", item)
			.param("at", Rows.ts(at))
			.update();
	}

}
