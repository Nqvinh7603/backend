package com.vinhnq.api.shared.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.IntegrationTestSupport;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Every hot query of a list/search endpoint has an index that can serve it. Test tables are tiny, so the planner is
 * told to avoid sequential scans; the assertion is that an index-based plan exists (EXPLAIN names the index).
 */
class DatabaseTuningTest extends IntegrationTestSupport {

	@Autowired
	TransactionTemplate tx;

	@Test
	void givenAppPool_whenAnyStatement_thenServerSideStatementTimeoutApplies() {
		assertThat(jdbc.queryForObject("show statement_timeout", String.class)).isEqualTo("5s");
		assertThat(jdbc.queryForObject("show idle_in_transaction_session_timeout", String.class)).isEqualTo("1min");
	}

	@ParameterizedTest(name = "{0}")
	@CsvSource(delimiter = '|', textBlock = """
			admin user search by email/name (trigram)   | select id from app_user where lower(email) like '%abc%' or lower(name) like '%abc%'                                              | trgm_ix
			admin user list, recent login first          | select id from app_user order by last_login_at desc nulls last, id desc limit 20                                                | app_user_last_login_ix
			user by email (login, linking)               | select id from app_user where lower(email) = 'a@example.com'                                                                     | app_user_email_lower_uq
			audit log keyset page                        | select id from audit_log where id < 1000 order by id desc limit 51                                                                | audit_log_pkey
			last impersonation of a user                 | select max(at) from audit_log where target = 'user:1' and action = 'impersonation.start'                                         | audit_log_target_action_at_ix
			review queue by status                       | select id from contribution where status = 'PENDING' order by created_at desc limit 20                                           | contribution_status_created_ix
			review queue unfiltered                      | select id from contribution order by created_at desc, id limit 20                                                                | contribution_created_ix
			public questions for a post                  | select id from contribution where status = 'ACCEPTED' and type = 'QUESTION' and post_slug = 'x' and locale = 'vi' order by reviewed_at desc | contribution_public_questions_ix/contribution_status_created_ix
			contributions of an author (rate limit)      | select count(*) from contribution where author_id = 1 and created_at > now() - interval '24 hours'                               | contribution_author_created_ix
			pending invites                              | select id from invite where accepted_at is null and revoked_at is null order by created_at desc limit 200                       | invite_open_created_ix
			mail outbox due rows                         | select id from mail_outbox where status = 'PENDING' and next_attempt_at <= now() order by next_attempt_at, id limit 10           | mail_outbox_due_ix
			login failures per email                     | select count(*) from login_attempt where email = 'a@example.com' and not success and at > now() - interval '15 minutes'          | login_attempt_email_ix
			login failures per IP                        | select count(*) from login_attempt where ip = '1.2.3.4' and not success and at > now() - interval '15 minutes'                   | login_attempt_ip_ix
			comment thread page (keyset)                 | select id from comment where target_type = 'POST' and target_key = 'x' and parent_id is null and id < 1000 order by id desc limit 21 | comment_thread_ix
			comment replies of a page of parents         | select id from comment where parent_id in (1, 2, 3) order by id                                      | comment_replies_ix
			comment rate limit (per author)              | select count(*) from comment where author_id = 1 and created_at > now() - interval '1 hour'          | comment_author_created_ix
			moderation queue (reported)                  | select id from comment where report_count > 0 and status <> 'DELETED' and id < 1000 order by id desc limit 21 | comment_moderation_ix
			moderation queue (hidden)                    | select id from comment where status = 'HIDDEN' order by id desc limit 21                              | comment_hidden_ix
			comment count of a thread                    | select visible from comment_count where target_type = 'POST' and target_key = 'x'                    | comment_count_pkey
			comment bans keyset page                     | select user_id from comment_ban order by created_at desc, user_id desc limit 21                      | comment_ban_created_ix
			public profile by username                   | select id from app_user where username = 'abc'                                                      | app_user_username_uq
			public profiles for the leaderboard job      | select id from app_user where profile_public and status = 'ACTIVE' and id > 0 order by id limit 200 | app_user_public_profiles_ix
			leaderboard page (keyset on position)        | select user_id from leaderboard_entry where period = 'WEEK' and metric = 'STREAK' and position > 20 order by position limit 21 | leaderboard_entry_pkey
			sessions of a user (sign out everywhere)     | select primary_id from spring_session where principal_name = '42'                                                                | spring_session_ix3
			""")
	void givenHotQuery_whenPlanned_thenAnIndexServesIt(String name, String sql, String expectedIndex) {
		List<String> plan = tx.execute(status -> {
			jdbc.execute("set local enable_seqscan = off");
			// Make row-by-row filtering expensive so the planner picks the index whose condition matches the query, not
			// whichever index other tests' leftover rows make look cheaper (plans flipped in CI on 07/12).
			jdbc.execute("set local cpu_tuple_cost = 1");
			jdbc.execute("set local cpu_operator_cost = 1");
			return jdbc.queryForList("explain " + sql, String.class);
		});

		// "a/b": either index is fine — on tiny test tables the planner's pick depends on which rows earlier tests left
		// (ACCEPTED program questions without post_slug made it flip in CI on 07/12).
		String text = String.join("\n", plan);
		assertThat(java.util.Arrays.stream(expectedIndex.split("/")).anyMatch(text::contains))
				.as(name + ": expected one of " + expectedIndex + " in\n" + text).isTrue();
	}

}
