package com.vinhnq.api.invite.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.invite.domain.CreatedInvite;
import com.vinhnq.api.invite.domain.Invite;
import com.vinhnq.api.invite.domain.InviteListItem;
import com.vinhnq.api.invite.domain.InviteStatus;
import com.vinhnq.api.invite.domain.InviteToken;
import com.vinhnq.api.invite.persistence.InviteRepository;
import com.vinhnq.api.mail.application.MailComposer;
import com.vinhnq.api.mail.application.MailService;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.rbac.application.RoleService;
import com.vinhnq.api.rbac.domain.RbacPolicy;
import com.vinhnq.api.rbac.domain.RoleDefinition;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.shared.domain.GoneException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class InviteService {

	private final InviteRepository invites;

	private final UserService users;

	private final AuditService audit;

	private final MailService mail;

	private final MailComposer composer;

	private final RoleService roles;

	private final AppProperties app;

	InviteService(InviteRepository invites, UserService users, AuditService audit, MailService mail,
			MailComposer composer, RoleService roles, AppProperties app) {
		this.invites = invites;
		this.users = users;
		this.audit = audit;
		this.mail = mail;
		this.composer = composer;
		this.roles = roles;
		this.app = app;
	}

	/** Convenience: role by key, Vietnamese email. */
	@Transactional
	public CreatedInvite create(AppUser actor, String rawEmail, String roleKey) {
		return create(actor, rawEmail, roles.resolve(null, roleKey), MailLocale.VI);
	}

	/**
	 * Same rank rules as assigning the role directly; replaces any pending invite for the same email and emails the
	 * link to the invitee.
	 */
	@Transactional
	public CreatedInvite create(AppUser actor, String rawEmail, RoleDefinition role, MailLocale locale) {
		RbacPolicy.checkCanAssign(users.actorOf(actor), role);
		String email = normalize(rawEmail);
		if (users.existsActiveWithEmail(email)) {
			throw new ConflictException("A user with this email already exists");
		}
		revokePendingFor(actor, email);
		InviteToken token = InviteToken.generate();
		Invite invite = invites.insert(email, role.id(), token, actor.id(), Invite.TTL);
		audit.record(actor.id(), "invite.create", target(invite.id()), Map.of("email", email, "role", role.key()));
		String link = app.baseUrl() + "/invite/" + token.value();
		mail.enqueue(composer.invite(locale, email, actor.name(), role.name(), link, Invite.TTL));
		return new CreatedInvite(invite, token, link);
	}

	@Transactional(readOnly = true)
	public List<InviteListItem> list(InviteStatus status) {
		return invites.findByStatus(status);
	}

	@Transactional
	public void revoke(AppUser actor, UUID id) {
		Invite invite = invites.findById(id).orElseThrow(() -> new NotFoundException("No invite " + id));
		if (invite.acceptedAt() != null) {
			throw new ConflictException("The invite was already accepted");
		}
		if (invite.role() != null) {
			RbacPolicy.checkCanAssign(users.actorOf(actor), roles.require(invite.role().id()));
		}
		if (invites.revoke(id)) {
			audit.record(actor.id(), "invite.revoke", target(id), Map.of("email", invite.email()));
		}
	}

	/** Public preview before sign-in: 404 if unknown, 410 if no longer usable. */
	@Transactional(readOnly = true)
	public Invite preview(String rawToken) {
		Invite invite = findByToken(rawToken).orElseThrow(() -> new NotFoundException("Unknown invite"));
		if (!invite.isPending(Instant.now())) {
			throw new GoneException("This invite is " + invite.status(Instant.now()).name().toLowerCase(Locale.ROOT));
		}
		return invite;
	}

	@Transactional(readOnly = true)
	public Optional<Invite> findPending(String rawToken) {
		return findByToken(rawToken).filter(i -> i.isPending(Instant.now()));
	}

	@Transactional(readOnly = true)
	public Optional<Invite> findPendingForEmail(String email) {
		return invites.findOpenByEmail(normalize(email)).stream().filter(i -> i.isPending(Instant.now())).findFirst();
	}

	/** Marks the invite accepted by {@code user} and raises their role (never lowers it). */
	@Transactional
	public AppUser accept(Invite invite, AppUser user) {
		if (!invites.accept(invite.id(), user.id())) {
			throw new GoneException("This invite is no longer valid");
		}
		audit.record(user.id(), "invite.accept", target(invite.id()), Map.of("email", invite.email(), "role",
				invite.role().key()));
		return users.raiseRole(user, roles.require(invite.role().id()));
	}

	private void revokePendingFor(AppUser actor, String email) {
		for (Invite old : invites.findOpenByEmail(email)) {
			if (old.isPending(Instant.now()) && invites.revoke(old.id())) {
				audit.record(actor.id(), "invite.revoke", target(old.id()), Map.of("email", email, "reason",
						"replaced"));
			}
		}
	}

	private Optional<Invite> findByToken(String rawToken) {
		return InviteToken.isWellFormed(rawToken) ? invites.findByToken(new InviteToken(rawToken)) : Optional.empty();
	}

	private static String normalize(String email) {
		return email.strip().toLowerCase(Locale.ROOT);
	}

	private static String target(UUID id) {
		return "invite:" + id;
	}

}
