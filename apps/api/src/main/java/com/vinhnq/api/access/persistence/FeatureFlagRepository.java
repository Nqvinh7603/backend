package com.vinhnq.api.access.persistence;

import com.vinhnq.api.access.domain.Audience;
import com.vinhnq.api.access.domain.Flag;
import com.vinhnq.api.access.domain.FlagSetting;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Collections;
import java.util.EnumMap;
import java.util.Map;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** {@code feature_flag} rows. Rows of keys the code no longer knows are ignored. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class FeatureFlagRepository {

	private static final String SELECT = """
			select f.key, f.audience, f.note, u.email, f.updated_at
			from feature_flag f left join app_user u on u.id = f.updated_by
			""";

	private final JdbcClient jdbc;

	public Map<Flag, FlagSetting> all() {
		Map<Flag, FlagSetting> result = new EnumMap<>(Flag.class);
		jdbc.sql(SELECT).query(FeatureFlagRepository::row).list().forEach(r -> r.ifPresent(s -> result.put(s.flag(), s)));
		return Collections.unmodifiableMap(result);
	}

	/** The row, locked until the transaction ends (two admins changing one flag at once). */
	public Optional<FlagSetting> lock(Flag flag) {
		return jdbc.sql(SELECT + " where f.key = :key for update of f")
			.param("key", flag.key())
			.query(FeatureFlagRepository::row)
			.optional()
			.flatMap(r -> r);
	}

	public void update(Flag flag, Audience audience, String note, long by, Instant at) {
		jdbc.sql("""
				update feature_flag set audience = :audience, note = :note, updated_by = :by, updated_at = :at
				where key = :key
				""")
			.param("audience", audience.name())
			.param("note", note)
			.param("by", by)
			.param("at", Timestamp.from(at))
			.param("key", flag.key())
			.update();
	}

	private static Optional<FlagSetting> row(ResultSet rs, int n) throws SQLException {
		Optional<Flag> flag = Flag.fromKey(rs.getString("key"));
		if (flag.isEmpty()) {
			return Optional.empty();
		}
		return Optional.of(new FlagSetting(flag.get(), Audience.valueOf(rs.getString("audience")), rs.getString("note"),
				rs.getString("email"), rs.getTimestamp("updated_at").toInstant()));
	}

}
