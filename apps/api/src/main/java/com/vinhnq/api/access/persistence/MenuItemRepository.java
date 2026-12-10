package com.vinhnq.api.access.persistence;

import com.vinhnq.api.access.domain.Audience;
import com.vinhnq.api.access.domain.Flag;
import com.vinhnq.api.access.domain.MenuBadge;
import com.vinhnq.api.access.domain.MenuGroup;
import com.vinhnq.api.access.domain.MenuItem;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** {@code menu_item} rows, in display order (group, then sort order). */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class MenuItemRepository {

	private static final String SELECT = """
			select key, group_key, label_vi, label_en, path, icon, sort_order, visible, badge, audience, required_flag,
			       required_permission, updated_at
			from menu_item
			""";

	private final JdbcClient jdbc;

	public List<MenuItem> all() {
		return jdbc.sql(SELECT + " order by group_key, sort_order, key").query(MenuItemRepository::row).list();
	}

	public Optional<MenuItem> lock(String key) {
		return jdbc.sql(SELECT + " where key = :key for update").param("key", key).query(MenuItemRepository::row).optional();
	}

	/** The group's items in their current order, locked until the transaction ends. */
	public List<MenuItem> lockGroup(MenuGroup group) {
		return jdbc.sql(SELECT + " where group_key = :group order by sort_order, key for update")
			.param("group", group.key())
			.query(MenuItemRepository::row)
			.list();
	}

	public void update(String key, MenuItem.Settings settings, long by, Instant at) {
		jdbc.sql("""
				update menu_item set visible = :visible, badge = :badge, audience = :audience,
				  required_flag = :flag, required_permission = :permission, updated_by = :by, updated_at = :at
				where key = :key
				""")
			.param("visible", settings.visible())
			.param("badge", settings.badge() == null ? null : settings.badge().name())
			.param("audience", settings.audience().name())
			.param("flag", settings.requiredFlag() == null ? null : settings.requiredFlag().key())
			.param("permission", settings.requiredPermission())
			.param("by", by)
			.param("at", Timestamp.from(at))
			.param("key", key)
			.update();
	}

	public void setSortOrder(String key, int sortOrder, long by, Instant at) {
		jdbc.sql("update menu_item set sort_order = :order, updated_by = :by, updated_at = :at where key = :key")
			.param("order", sortOrder)
			.param("by", by)
			.param("at", Timestamp.from(at))
			.param("key", key)
			.update();
	}

	private static MenuItem row(ResultSet rs, int n) throws SQLException {
		String badge = rs.getString("badge");
		String flagKey = rs.getString("required_flag");
		Optional<Flag> flag = flagKey == null ? Optional.empty() : Flag.fromKey(flagKey);
		// A flag the code no longer knows cannot be checked: hide the item rather than show it to everyone.
		Audience audience = flagKey != null && flag.isEmpty() ? Audience.OFF : Audience.valueOf(rs.getString("audience"));
		return new MenuItem(rs.getString("key"), MenuGroup.fromKey(rs.getString("group_key")).orElseThrow(),
				rs.getString("label_vi"), rs.getString("label_en"), rs.getString("path"), rs.getString("icon"),
				rs.getInt("sort_order"), rs.getBoolean("visible"), badge == null ? null : MenuBadge.valueOf(badge),
				audience, flag.orElse(null),
				rs.getString("required_permission"), rs.getTimestamp("updated_at").toInstant());
	}

}
