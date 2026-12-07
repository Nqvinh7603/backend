package com.vinhnq.api.pro.persistence;

import com.vinhnq.api.pro.domain.UserRef;
import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;

/** Column helpers shared by the Pro repositories. */
final class Rows {

	/** Joins the holder of a row ({@code x.user_id}) as {@code u_*} columns. */
	static final String USER_COLUMNS = "u.id as u_id, u.email as u_email, u.name as u_name, u.avatar_url as u_avatar, ur.rank as u_rank";

	static final String USER_JOIN = " join app_user u on u.id = x.user_id join role ur on ur.id = u.role_id ";

	/** Like {@link #USER_JOIN} for payment orders: an order outlives its deleted buyer (user_id null, V34). */
	static final String BUYER_JOIN = " left join app_user u on u.id = x.user_id left join role ur on ur.id = u.role_id ";

	/** What {@link #user} shows for the buyer of an order whose account was deleted. */
	static final String DELETED_NAME = "Deleted account";

	private Rows() {
	}

	static Instant instant(ResultSet rs, String column) throws SQLException {
		Timestamp t = rs.getTimestamp(column);
		return t == null ? null : t.toInstant();
	}

	static LocalDate date(ResultSet rs, String column) throws SQLException {
		Date d = rs.getDate(column);
		return d == null ? null : d.toLocalDate();
	}

	static Long nullableLong(ResultSet rs, String column) throws SQLException {
		long value = rs.getLong(column);
		return rs.wasNull() ? null : value;
	}

	static Timestamp ts(Instant instant) {
		return instant == null ? null : Timestamp.from(instant);
	}

	static UserRef user(ResultSet rs) throws SQLException {
		if (rs.getObject("u_id") == null) {
			return new UserRef(0, "", DELETED_NAME, null, 0);
		}
		return new UserRef(rs.getLong("u_id"), rs.getString("u_email"), rs.getString("u_name"),
				rs.getString("u_avatar"), rs.getInt("u_rank"));
	}

	/** {@code q} as a case-insensitive "contains" pattern on email, or null. */
	static String like(String q) {
		if (q == null || q.isBlank()) {
			return null;
		}
		String escaped = q.strip().toLowerCase(java.util.Locale.ROOT).replace("\\", "\\\\").replace("%", "\\%")
			.replace("_", "\\_");
		return "%" + escaped + "%";
	}

}
