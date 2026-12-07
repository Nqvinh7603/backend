package com.vinhnq.api.mail.persistence;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** On/off switches of the automated mails ({@code mail_automation}); a missing row means on. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class MailAutomationRepository {

	private final JdbcClient jdbc;

	public Optional<Boolean> enabled(String key) {
		return jdbc.sql("select enabled from mail_automation where key = ?").param(key).query(Boolean.class).optional();
	}

	public Map<String, Boolean> all() {
		Map<String, Boolean> states = new HashMap<>();
		jdbc.sql("select key, enabled from mail_automation")
			.query(rs -> {
				states.put(rs.getString("key"), rs.getBoolean("enabled"));
			});
		return states;
	}

	public void save(String key, boolean enabled, long actorId) {
		jdbc.sql("""
				insert into mail_automation (key, enabled, updated_at, updated_by) values (?, ?, now(), ?)
				on conflict (key) do update set enabled = excluded.enabled, updated_at = now(),
				    updated_by = excluded.updated_by
				""").params(key, enabled, actorId).update();
	}

}
