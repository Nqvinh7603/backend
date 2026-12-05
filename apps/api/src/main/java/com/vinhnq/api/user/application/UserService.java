package com.vinhnq.api.user.application;

import com.vinhnq.api.rbac.application.RoleService;
import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.rbac.domain.RoleDefinition;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.user.domain.AccountCreated;
import com.vinhnq.api.user.domain.AccountVerified;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.GoogleProfile;
import com.vinhnq.api.user.domain.OwnerEmails;
import com.vinhnq.api.user.domain.Subscriber;
import com.vinhnq.api.user.domain.UserNotFoundException;
import com.vinhnq.api.user.persistence.UserRepository;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserService {

	private final UserRepository users;

	private final RoleService roles;

	private final OwnerEmails owners;

	private final ApplicationEventPublisher events;

	UserService(UserRepository users, RoleService roles, AppProperties app, ApplicationEventPublisher events) {
		this.users = users;
		this.roles = roles;
		this.owners = new OwnerEmails(app.ownerEmails());
		this.events = events;
	}

	/**
	 * Creates the user (as MEMBER) on first sign-in, refreshes profile and last_login_at afterwards. A new account
	 * raises {@link AccountCreated}.
	 */
	@Transactional
	public AppUser upsert(GoogleProfile profile) {
		boolean isNew = users.findByGoogleSub(profile.sub()).isEmpty();
		users.upsert(profile);
		AppUser user = users.findByGoogleSub(profile.sub()).orElseThrow();
		if (isNew) {
			events.publishEvent(new AccountCreated(user.id(), profile.emailVerified()));
		}
		return user;
	}

	/** The owner of this account just proved its email (verification link): raises {@link AccountVerified}. */
	@Transactional
	public void emailVerified(long userId) {
		events.publishEvent(new AccountVerified(userId));
	}

	public boolean isOwnerEmail(String verifiedEmail) {
		return owners.isOwner(verifiedEmail);
	}

	/** OWNER_EMAILS bootstrap, re-applied on every login with a proven email. The only way to become OWNER. */
	@Transactional
	public AppUser promoteIfOwner(AppUser user, String verifiedEmail) {
		return owners.isOwner(verifiedEmail) ? raiseRole(user, roles.require(SystemRole.OWNER)) : user;
	}

	/** Password sign-up before verification: a MEMBER without Google identity. */
	@Transactional
	public AppUser createPasswordUser(String email, String name, String locale, boolean notifyNewPosts) {
		AppUser user = users.insertPasswordUser(email.strip().toLowerCase(Locale.ROOT), name, normalizeLocale(locale),
				notifyNewPosts);
		events.publishEvent(new AccountCreated(user.id(), false));
		return user;
	}

	/**
	 * Newsletter opt-in and mail language.
	 *
	 * @param locale {@code vi|en}, or null to keep the stored one
	 */
	@Transactional
	public AppUser updatePreferences(AppUser user, boolean notifyNewPosts, String locale) {
		users.updatePreferences(user.id(), notifyNewPosts, locale == null ? null : normalizeLocale(locale));
		return users.findById(user.id()).orElseThrow();
	}

	/**
	 * One-click unsubscribe link of a marketing mail (or its undo): the newsletter and every other marketing mail
	 * (re-engagement) go off, or back on. False if the user no longer exists.
	 */
	@Transactional
	public boolean setNotifyNewPosts(long userId, boolean notify) {
		return users.setMarketingMail(userId, notify);
	}

	@Transactional(readOnly = true)
	public List<Subscriber> subscribers() {
		return users.findSubscribers();
	}

	@Transactional(readOnly = true)
	public long countSubscribers() {
		return users.countSubscribers();
	}

	/** Attaches a Google identity to an account that has none (same verified email, so it counts as verified). */
	@Transactional
	public boolean linkGoogle(AppUser user, String sub) {
		boolean linked = users.linkGoogle(user.id(), sub);
		if (linked) {
			events.publishEvent(new AccountVerified(user.id()));
		}
		return linked;
	}

	@Transactional
	public AppUser recordLogin(AppUser user) {
		users.touchLogin(user.id());
		return users.findById(user.id()).orElseThrow();
	}

	@Transactional
	public void rename(AppUser user, String name) {
		users.rename(user.id(), name);
	}

	/** Gives the user {@code role} if it ranks higher than their current one; never downgrades. */
	@Transactional
	public AppUser raiseRole(AppUser user, RoleDefinition role) {
		if (role.rank() <= user.role().rank()) {
			return user;
		}
		users.updateRole(user.id(), role.id());
		return users.findById(user.id()).orElseThrow();
	}

	/** The user as an RBAC actor: their role and its permissions. */
	@Transactional(readOnly = true)
	public Actor actorOf(AppUser user) {
		return new Actor(user.id(), user.role(), roles.permissionsOf(user.role().id()));
	}

	@Transactional(readOnly = true)
	public Optional<AppUser> findBySub(String sub) {
		return users.findByGoogleSub(sub);
	}

	@Transactional(readOnly = true)
	public Optional<AppUser> findByEmail(String email) {
		return users.findByEmail(email);
	}

	@Transactional(readOnly = true)
	public Optional<AppUser> findById(long id) {
		return users.findById(id);
	}

	@Transactional(readOnly = true)
	public AppUser requireById(long id) {
		return users.findById(id).orElseThrow(() -> new UserNotFoundException("id " + id));
	}

	@Transactional(readOnly = true)
	public AppUser requireBySub(String sub) {
		return users.findByGoogleSub(sub).orElseThrow(() -> new UserNotFoundException(sub));
	}

	/** Public display names (first word only), by user id; users without a name are absent. */
	@Transactional(readOnly = true)
	public Map<Long, String> firstNames(Collection<Long> ids) {
		return users.findAllById(ids)
			.stream()
			.filter(u -> u.firstName() != null)
			.collect(Collectors.toMap(AppUser::id, AppUser::firstName));
	}

	@Transactional(readOnly = true)
	public boolean existsActiveWithEmail(String email) {
		return users.existsActiveWithEmail(email);
	}

	private static String normalizeLocale(String locale) {
		return "en".equalsIgnoreCase(locale) ? "en" : "vi";
	}

}
