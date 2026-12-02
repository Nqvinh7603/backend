package com.vinhnq.api.pro.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.invite.domain.InviteAccepted;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Given an event published inside a transaction, When it commits, Then the Pro module's listener runs in its own
 * transaction and the publication registry ends empty (completed rows are deleted). Given a rollback, nothing runs.
 */
class ProEventHandlersTest extends IntegrationTestSupport {

	@Autowired
	ApplicationEventPublisher events;

	@Autowired
	TransactionTemplate tx;

	private int inviteGrants(long userId) {
		return jdbc.queryForObject("select count(*) from entitlement where user_id = ? and source = 'INVITE'",
				Integer.class, userId);
	}

	private int pendingPublications() {
		return jdbc.queryForObject("select count(*) from event_publication where completion_date is null", Integer.class);
	}

	@Test
	void givenInviteWithPro_whenAcceptCommits_thenTheProModuleGrantsIt_andNoPublicationIsLeft() {
		AppUser member = existingUser();
		AppUser inviter = existingUser();
		Instant until = Instant.now().plus(Duration.ofDays(30));
		tx.executeWithoutResult(s -> events.publishEvent(new InviteAccepted(UUID.randomUUID(), member.id(), inviter.id(), true, until)));
		assertThat(inviteGrants(member.id())).isEqualTo(1);
		assertThat(jdbc.queryForObject("select granted_by from entitlement where user_id = ? and source = 'INVITE'",
				Long.class, member.id())).isEqualTo(inviter.id());
		assertThat(pendingPublications()).isZero();
	}

	@Test
	void givenInviteWithoutPro_thenNoGrant() {
		AppUser member = existingUser();
		tx.executeWithoutResult(s -> events.publishEvent(new InviteAccepted(UUID.randomUUID(), member.id(), existingUser().id(), false, null)));
		assertThat(inviteGrants(member.id())).isZero();
	}

	@Test
	void givenRollback_thenTheListenerNeverRuns() {
		AppUser member = existingUser();
		tx.executeWithoutResult(s -> {
			events.publishEvent(new InviteAccepted(UUID.randomUUID(), member.id(), existingUser().id(), true, null));
			s.setRollbackOnly();
		});
		assertThat(inviteGrants(member.id())).isZero();
		assertThat(pendingPublications()).isZero();
	}

}
