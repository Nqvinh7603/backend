package com.vinhnq.api.user.persistence;

import com.vinhnq.api.shared.domain.PageResult;
import com.vinhnq.api.shared.security.AccountLookup.Account;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.GoogleProfile;
import com.vinhnq.api.user.domain.Subscriber;
import com.vinhnq.api.user.domain.UserSearch;
import com.vinhnq.api.user.domain.UserStatus;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Repository;

/** Persistence port for users: hides JPA entities behind domain records. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class UserRepository {

	private static final Sort RECENT_LOGIN_FIRST = Sort.by(Sort.Order.desc("lastLoginAt").nullsLast(),
			Sort.Order.desc("id"));

	private final AppUserJpaRepository jpa;

	private final AppUserEntityMapper mapper;

	public void upsert(GoogleProfile profile) {
		jpa.upsert(profile.sub(), profile.email(), profile.name(), profile.avatarUrl());
	}

	public Optional<AppUser> findById(long id) {
		return jpa.findById(id).map(mapper::toDomain);
	}

	public Optional<AppUser> findByGoogleSub(String sub) {
		return jpa.findByGoogleSub(sub).map(mapper::toDomain);
	}

	public List<AppUser> findAllById(Collection<Long> ids) {
		return ids.isEmpty() ? List.of() : jpa.findByIdIn(ids).stream().map(mapper::toDomain).toList();
	}

	public Optional<AppUser> findByEmail(String email) {
		return jpa.findByEmailLower(email.toLowerCase(Locale.ROOT)).map(mapper::toDomain);
	}

	/** Email must already be lower-case. */
	public AppUser insertProviderUser(String email, String name, String avatarUrl) {
		jpa.insertProviderUser(email, name, avatarUrl);
		return findByEmail(email).orElseThrow();
	}

	/** Email must already be lower-case; locale is {@code vi|en}. */
	public AppUser insertPasswordUser(String email, String name, String locale, boolean marketingConsent) {
		jpa.insertPasswordUser(email, name, locale, marketingConsent);
		return findByEmail(email).orElseThrow();
	}

	/** @param locale {@code vi|en}, or null to keep the current one */
	public boolean updatePreferences(long id, boolean notifyNewPosts, String locale) {
		return jpa.updatePreferences(id, notifyNewPosts, locale) == 1;
	}

	/** @param reopen the member switches mail back on themselves: also clears an opt-out */
	public boolean consentToMarketing(long id, String source, boolean notify, boolean reopen) {
		return jpa.consentToMarketing(id, source, notify, reopen) == 1;
	}

	public boolean optOutOfMarketing(long id) {
		return jpa.optOutOfMarketing(id) == 1;
	}

	public boolean dismissMarketingPrompt(long id) {
		return jpa.dismissMarketingPrompt(id) == 1;
	}

	public List<Subscriber> findSubscribers() {
		return jpa.findSubscribers()
			.stream()
			.map(row -> new Subscriber(((Number) row[0]).longValue(), (String) row[1], (String) row[2],
					(String) row[3]))
			.toList();
	}

	public long countSubscribers() {
		return jpa.countSubscribers();
	}

	public boolean linkGoogle(long id, String sub) {
		return jpa.linkGoogle(id, sub) == 1;
	}

	public void touchLogin(long id) {
		jpa.touchLogin(id);
	}

	public void rename(long id, String name) {
		jpa.rename(id, name);
	}

	public boolean existsActiveWithEmail(String email) {
		return jpa.existsActiveWithEmail(email.toLowerCase(Locale.ROOT));
	}

	public void updateRole(long id, long roleId) {
		jpa.updateRole(id, roleId);
	}

	/** Status, role key and permission keys of a user, in one query; empty if the user is gone. */
	public Optional<Account> findAccount(long id) {
		return jpa.findAccount(id).stream().findFirst().map(row -> {
			String permissions = (String) row[2];
			Set<String> keys = permissions.isEmpty() ? Set.of() : Set.of(permissions.split(","));
			return new Account((String) row[1], keys, UserStatus.ACTIVE.name().equals(row[0]));
		});
	}

	public void updateStatus(long id, UserStatus status) {
		jpa.updateStatus(id, status.name());
	}

	public PageResult<AppUser> search(UserSearch search) {
		Page<AppUserEntity> page = jpa.search(likePattern(search.query()), search.roleKey(), search.status(),
				PageRequest.of(search.page(), search.size(), RECENT_LOGIN_FIRST));
		return new PageResult<>(page.map(mapper::toDomain).getContent(), search.page(), search.size(),
				page.getTotalElements());
	}

	private static String likePattern(String query) {
		if (query == null || query.isBlank()) {
			return null;
		}
		String escaped = query.strip().toLowerCase(Locale.ROOT).replace("\\", "\\\\").replace("%", "\\%")
			.replace("_", "\\_");
		return "%" + escaped + "%";
	}

}
