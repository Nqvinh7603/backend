package com.vinhnq.api.pro.persistence;

import com.vinhnq.api.pro.domain.MaxLaunch;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** The Max launch switch (pro_max_launch, one row) and the launch-offer voucher window. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class MaxLaunchRepository {

	private final JdbcClient jdbc;

	public MaxLaunch get() {
		return jdbc.sql("select enabled, launched_at from pro_max_launch where id = 1")
			.query((rs, n) -> new MaxLaunch(rs.getBoolean("enabled"), Rows.instant(rs, "launched_at")))
			.optional()
			.orElse(MaxLaunch.OFF);
	}

	/** Row lock for the rest of the transaction (two owners switching at once). */
	public MaxLaunch lock() {
		return jdbc.sql("select enabled, launched_at from pro_max_launch where id = 1 for update")
			.query((rs, n) -> new MaxLaunch(rs.getBoolean("enabled"), Rows.instant(rs, "launched_at")))
			.optional()
			.orElse(MaxLaunch.OFF);
	}

	/** Sets the switch; {@code launched_at} is only set the first time it goes on. */
	public void set(boolean enabled, Instant at, long by) {
		jdbc.sql("""
				update pro_max_launch set enabled = :enabled, updated_at = :at, updated_by = :by,
				  launched_at = case when :enabled and launched_at is null then :at else launched_at end
				where id = 1
				""")
			.param("enabled", enabled)
			.param("at", Rows.ts(at))
			.param("by", by)
			.update();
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
