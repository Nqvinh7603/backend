package com.vinhnq.api.bugreport.persistence;

import com.vinhnq.api.bugreport.domain.BugReportFilter;
import com.vinhnq.api.bugreport.domain.BugReportItem;
import com.vinhnq.api.bugreport.domain.BugReportKind;
import com.vinhnq.api.bugreport.domain.BugReportStatus;
import com.vinhnq.api.bugreport.domain.NewBugReport;
import com.vinhnq.api.bugreport.domain.Screenshot;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * bug_report and bug_report_screenshot (V66). The member's name and email are read with a join on app_user (the admin
 * list shows who sent it), like the admin summary reads other tables straight. ip_hash is written, never read back out.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class BugReportRepository {

	private static final String COLUMNS = """
			r.id, r.kind, r.status, r.message, r.expected, r.steps, r.email, r.user_id, u.name as user_name,
			u.email as user_email, r.page_url, r.locale, r.viewport, r.user_agent, r.app_version, r.console_errors,
			r.has_screenshot, r.admin_note, r.handled_by, r.handled_at, r.created_at""";

	/** Console errors are stored one per line (each line is already one-line and scrubbed). */
	private static final String SEPARATOR = "\n";

	private final JdbcClient jdbc;

	/**
	 * Serializes reports from one IP (transaction-scoped advisory lock) so two parallel posts cannot both pass the hourly
	 * limit, then counts the reports of the last {@code window} from this IP or this account.
	 */
	public long lockAndCountRecent(String ipHash, Long userId, Instant since) {
		jdbc.sql("select 1 from pg_advisory_xact_lock(hashtext('bug_report:' || :ip))")
			.param("ip", ipHash)
			.query(Integer.class)
			.single();
		return jdbc.sql("""
				select count(*) from bug_report
				where created_at > :since and (ip_hash = :ip or user_id = cast(:user as bigint))""")
			.param("since", Timestamp.from(since))
			.param("ip", ipHash)
			.param("user", userId)
			.query(Long.class)
			.single();
	}

	/**
	 * Mentor requests ({@code mentor}), or feedback and bugs together, created after {@code since} (the owner mail goes
	 * out only for the first one of a quiet hour).
	 */
	public long countSince(Instant since, boolean mentor) {
		return jdbc.sql("select count(*) from bug_report where created_at > :since and (kind = 'MENTOR') = :mentor")
			.param("since", Timestamp.from(since))
			.param("mentor", mentor)
			.query(Long.class)
			.single();
	}

	/** Mentor requests, or feedback and bugs together, still waiting. */
	public long countNew(boolean mentor) {
		return jdbc.sql("select count(*) from bug_report where status = 'NEW' and (kind = 'MENTOR') = :mentor")
			.param("mentor", mentor)
			.query(Long.class)
			.single();
	}

	public long insert(NewBugReport report, String ipHash, Instant now) {
		long id = jdbc.sql("""
				insert into bug_report (kind, message, expected, steps, email, user_id, page_url, locale, viewport,
				                        user_agent, app_version, console_errors, has_screenshot, ip_hash, created_at)
				values (:kind, :message, :expected, :steps, :email, :user, :page, :locale, :viewport, :agent, :version,
				        :errors, :shot, :ip, :now)
				returning id""")
			.param("kind", report.kind().name())
			.param("message", report.message())
			.param("expected", report.expected())
			.param("steps", report.steps())
			.param("email", report.email())
			.param("user", report.userId())
			.param("page", report.pageUrl())
			.param("locale", report.locale())
			.param("viewport", report.viewport())
			.param("agent", report.userAgent())
			.param("version", report.appVersion())
			.param("errors", report.consoleErrors().isEmpty() ? null : String.join(SEPARATOR, report.consoleErrors()))
			.param("shot", report.screenshot() != null)
			.param("ip", ipHash)
			.param("now", Timestamp.from(now))
			.query(Long.class)
			.single();
		if (report.screenshot() != null) {
			jdbc.sql("insert into bug_report_screenshot (report_id, content_type, bytes) values (:id, :type, :bytes)")
				.param("id", id)
				.param("type", report.screenshot().contentType())
				.param("bytes", report.screenshot().bytes())
				.update();
		}
		return id;
	}

	/** Newest first; {@code total} counts the filtered rows. */
	public Page page(BugReportFilter filter, long offset, int limit) {
		Map<String, Object> params = new HashMap<>();
		StringBuilder where = new StringBuilder("true");
		if (filter.status() != null) {
			where.append(" and r.status = :status");
			params.put("status", filter.status().name());
		}
		if (filter.kind() != null) {
			where.append(" and r.kind = :kind");
			params.put("kind", filter.kind().name());
		}
		if (filter.query() != null && !filter.query().isBlank()) {
			where.append(" and (r.message ilike :q escape '\\' or r.email ilike :q escape '\\'"
					+ " or r.page_url ilike :q escape '\\' or u.email ilike :q escape '\\')");
			params.put("q", "%" + filter.query().strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%");
		}
		long total = jdbc.sql("select count(*) from bug_report r left join app_user u on u.id = r.user_id where " + where)
			.params(params)
			.query(Long.class)
			.single();
		params.put("limit", limit);
		params.put("offset", offset);
		List<BugReportItem> items = jdbc
			.sql("select " + COLUMNS + " from bug_report r left join app_user u on u.id = r.user_id where " + where
					+ " order by r.created_at desc, r.id desc limit :limit offset :offset")
			.params(params)
			.query(BugReportRepository::item)
			.list();
		return new Page(items, total);
	}

	public record Page(List<BugReportItem> items, long total) {
	}

	public Optional<BugReportItem> find(long id) {
		return jdbc.sql("select " + COLUMNS + " from bug_report r left join app_user u on u.id = r.user_id where r.id = :id")
			.param("id", id)
			.query(BugReportRepository::item)
			.optional();
	}

	public Optional<Screenshot> screenshot(long id) {
		return jdbc.sql("select content_type, bytes from bug_report_screenshot where report_id = :id")
			.param("id", id)
			.query((rs, n) -> new Screenshot(rs.getString("content_type"), rs.getBytes("bytes")))
			.optional();
	}

	/** @return whether the report exists */
	public boolean update(long id, BugReportStatus status, String note, long adminId, Instant now) {
		return jdbc.sql("""
				update bug_report set status = :status, admin_note = :note, handled_by = :admin, handled_at = :now
				where id = :id""")
			.param("status", status.name())
			.param("note", note)
			.param("admin", adminId)
			.param("now", Timestamp.from(now))
			.param("id", id)
			.update() > 0;
	}

	private static BugReportItem item(ResultSet rs, int n) throws SQLException {
		String errors = rs.getString("console_errors");
		Timestamp handledAt = rs.getTimestamp("handled_at");
		return new BugReportItem(rs.getLong("id"), BugReportKind.valueOf(rs.getString("kind")),
				BugReportStatus.valueOf(rs.getString("status")), rs.getString("message"), rs.getString("expected"),
				rs.getString("steps"), rs.getString("email"), rs.getObject("user_id", Long.class),
				rs.getString("user_name"), rs.getString("user_email"), rs.getString("page_url"), rs.getString("locale"),
				rs.getString("viewport"), rs.getString("user_agent"), rs.getString("app_version"),
				errors == null ? List.of() : Arrays.asList(errors.split(SEPARATOR)), rs.getBoolean("has_screenshot"),
				rs.getString("admin_note"), rs.getObject("handled_by", Long.class),
				handledAt == null ? null : handledAt.toInstant(), rs.getTimestamp("created_at").toInstant());
	}

}
