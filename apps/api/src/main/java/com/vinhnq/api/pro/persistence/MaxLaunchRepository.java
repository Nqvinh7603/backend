package com.vinhnq.api.pro.persistence;

import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * When Max was first launched (pro_max_launch, one row) and the launch-offer voucher window. Whether Max is on sale
 * now is the {@code pro_max} feature flag (V53).
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class MaxLaunchRepository {

	private final JdbcClient jdbc;

	/** The first launch, or null if Max was never launched. */
	public Instant launchedAt() {
		return jdbc.sql("select launched_at from pro_max_launch where id = 1")
			.query((rs, n) -> Rows.instant(rs, "launched_at"))
			.optional()
			.orElse(null);
	}

	/** Records the first launch; false (and no change) when Max was launched before. */
	public boolean markLaunched(Instant at, long by) {
		return jdbc.sql("""
				update pro_max_launch set launched_at = :at, updated_at = :at, updated_by = :by
				where id = 1 and launched_at is null
				""")
			.param("at", Rows.ts(at))
			.param("by", by)
			.update() == 1;
	}

	/** Opens the launch-offer voucher for [from, until) (only once: a voucher that already has dates stays as it is). */
	public void openLaunchVoucher(String code, Instant from, Instant until) {
		jdbc.sql("""
				update pro_voucher set active = true, starts_at = :from, ends_at = :until
				where code = :code and starts_at is null and ends_at is null
				""")
			.param("code", code)
			.param("from", Rows.ts(from))
			.param("until", Rows.ts(until))
			.update();
	}

}
