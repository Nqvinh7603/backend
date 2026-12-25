package com.vinhnq.api.notification.persistence;

import com.vinhnq.api.notification.domain.Category;
import com.vinhnq.api.notification.domain.NewNotification;
import com.vinhnq.api.notification.domain.Notification;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** notification, notification_mute (V96). */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class NotificationRepository {

	/** A reply that was deleted or hidden for review is not shown, nor counted. */
	private static final String SHOWN = """
			n.user_id = :user and (n.comment_id is null
			  or exists (select 1 from comment c where c.id = n.comment_id and c.status = 'VISIBLE'))
			""";

	private final JdbcClient jdbc;

	public record Reader(long id, String locale) {
	}

	/** Active accounts only. */
	public Optional<Reader> reader(long userId) {
		return jdbc.sql("select id, locale from app_user where id = :id and status = 'ACTIVE'")
			.param("id", userId)
			.query(Reader.class)
			.optional();
	}

	public Optional<Reader> readerByEmail(String email) {
		return jdbc.sql("select id, locale from app_user where lower(email) = lower(:email) and status = 'ACTIVE'")
			.param("email", email)
			.query(Reader.class)
			.optional();
	}

	public List<Reader> owners() {
		return jdbc.sql("""
				select u.id, u.locale from app_user u join role r on r.id = u.role_id
				where r.key = 'OWNER' and u.status = 'ACTIVE' order by u.id
				""").query(Reader.class).list();
	}

	/** Empty when the member muted the category or already has this one. */
	public Optional<Long> add(long userId, NewNotification n, Instant now) {
		return jdbc.sql("""
				insert into notification (user_id, category, kind, title, body, href, comment_id, source_key, created_at)
				select :user, :category, :kind, :title, :body, :href, cast(:comment as bigint), :source, :now
				where not exists (select 1 from notification_mute where user_id = :user and category = :category)
				on conflict (user_id, source_key) do nothing
				returning id
				""")
			.param("user", userId)
			.param("category", n.category().name())
			.param("kind", n.kind())
			.param("title", n.title())
			.param("body", n.body())
			.param("href", n.href())
			.param("comment", n.commentId())
			.param("source", n.sourceKey())
			.param("now", Timestamp.from(now))
			.query(Long.class)
			.optional();
	}

	public List<Notification> page(long userId, Long before, boolean unreadOnly, int limit) {
		return jdbc
			.sql("select n.id, n.category, n.kind, n.title, n.body, n.href, n.created_at, n.read_at from notification n where "
					+ SHOWN + (before == null ? "" : " and n.id < :before") + (unreadOnly ? " and n.read_at is null" : "")
					+ " order by n.id desc limit :limit")
			.param("user", userId)
			.param("limit", limit)
			.params(before == null ? java.util.Map.of() : java.util.Map.of("before", before))
			.query((rs, i) -> new Notification(rs.getLong("id"), Category.valueOf(rs.getString("category")),
					rs.getString("kind"), rs.getString("title"), rs.getString("body"), rs.getString("href"),
					rs.getTimestamp("created_at").toInstant(), rs.getTimestamp("read_at") != null))
			.list();
	}

	/** Counts at most {@code cap}: the badge says "99+" beyond that. */
	public int countUnread(long userId, int cap) {
		return jdbc
			.sql("select count(*) from (select 1 from notification n where " + SHOWN
					+ " and n.read_at is null limit :cap) unread")
			.param("user", userId)
			.param("cap", cap)
			.query(Integer.class)
			.single();
	}

	public void markRead(long userId, long id, Instant now) {
		jdbc.sql("update notification set read_at = :now where user_id = :user and id = :id and read_at is null")
			.param("now", Timestamp.from(now))
			.param("user", userId)
			.param("id", id)
			.update();
	}

	/** Up to and including {@code upTo}: one that arrived after the list was drawn stays unread. */
	public void markAllRead(long userId, long upTo, Instant now) {
		jdbc.sql("update notification set read_at = :now where user_id = :user and id <= :upTo and read_at is null")
			.param("now", Timestamp.from(now))
			.param("user", userId)
			.param("upTo", upTo)
			.update();
	}

	public void delete(long userId, long id) {
		jdbc.sql("delete from notification where user_id = :user and id = :id").param("user", userId).param("id", id).update();
	}

	public Set<Category> muted(long userId) {
		return jdbc.sql("select category from notification_mute where user_id = :user")
			.param("user", userId)
			.query(String.class)
			.stream()
			.map(Category::valueOf)
			.collect(Collectors.toSet());
	}

	public void setMuted(long userId, Category category, boolean muted) {
		String sql = muted ? "insert into notification_mute (user_id, category) values (:user, :category) on conflict do nothing"
				: "delete from notification_mute where user_id = :user and category = :category";
		jdbc.sql(sql).param("user", userId).param("category", category.name()).update();
	}

	public int purgeBefore(Instant before) {
		return jdbc.sql("delete from notification where created_at < :before")
			.param("before", Timestamp.from(before))
			.update();
	}

}
