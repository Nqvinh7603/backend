package com.vinhnq.api.access.application;

import com.vinhnq.api.access.domain.Viewer;
import com.vinhnq.api.rbac.application.ActorProvider;
import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.shared.security.SessionUser;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.stereotype.Component;

/**
 * Turns the request's authentication into a {@link Viewer}. Role and permissions come from its authorities, which
 * AccountStatusFilter reloads from the database on every request; the tier is read only if an audience asks for it.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class Viewers {

	private final MemberTiers tiers;

	private final ActorProvider actors;

	Viewer of(Authentication authentication) {
		if (authentication == null || !authentication.isAuthenticated()
				|| !(authentication.getPrincipal() instanceof SessionUser user)) {
			return Viewer.GUEST;
		}
		Set<String> authorities = authentication.getAuthorities()
			.stream()
			.map(GrantedAuthority::getAuthority)
			.collect(Collectors.toSet());
		boolean staff = authorities.stream().anyMatch(a -> a.startsWith("PERM_"));
		return new SessionViewer(user.id(), authorities.contains("ROLE_OWNER"), staff, tiers);
	}

	/** A member known only by id (a service deciding for a user, outside a request's authentication). */
	Viewer of(long userId) {
		Actor actor = actors.actorOf(userId);
		return new SessionViewer(userId, actor.isOwner(), !actor.permissions().isEmpty(), tiers);
	}

	/** A signed-in member; the tier is read once, on first use. */
	private static final class SessionViewer implements Viewer {

		private final long userId;

		private final boolean owner;

		private final boolean staff;

		private final MemberTiers tiers;

		private MemberTiers.Tier tier;

		SessionViewer(long userId, boolean owner, boolean staff, MemberTiers tiers) {
			this.userId = userId;
			this.owner = owner;
			this.staff = staff;
			this.tiers = tiers;
		}

		@Override
		public boolean signedIn() {
			return true;
		}

		@Override
		public boolean owner() {
			return owner;
		}

		@Override
		public boolean staff() {
			return staff;
		}

		@Override
		public boolean max() {
			return tier() == MemberTiers.Tier.MAX;
		}

		@Override
		public boolean pro() {
			return tier() != MemberTiers.Tier.FREE;
		}

		private MemberTiers.Tier tier() {
			if (tier == null) {
				tier = tiers.tierOf(userId);
			}
			return tier;
		}

	}

}
