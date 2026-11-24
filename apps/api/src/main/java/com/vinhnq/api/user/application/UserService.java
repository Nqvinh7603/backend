package com.vinhnq.api.user.application;

import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.GoogleProfile;
import com.vinhnq.api.user.domain.Role;
import com.vinhnq.api.user.domain.UserNotFoundException;
import com.vinhnq.api.user.persistence.UserRepository;
import java.util.Collection;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserService {

	private final UserRepository users;

	UserService(UserRepository users) {
		this.users = users;
	}

	/** Creates the user (as MEMBER) on first sign-in, refreshes profile and last_login_at afterwards. */
	@Transactional
	public AppUser upsert(GoogleProfile profile) {
		users.upsert(profile);
		return users.findByGoogleSub(profile.sub()).orElseThrow();
	}

	/** Raises the user's role to {@code role} if it is higher; never downgrades. */
	@Transactional
	public AppUser raiseRole(AppUser user, Role role) {
		if (!role.outranks(user.role())) {
			return user;
		}
		users.updateRole(user.id(), role);
		return users.findById(user.id()).orElseThrow();
	}

	@Transactional(readOnly = true)
	public Optional<AppUser> findBySub(String sub) {
		return users.findByGoogleSub(sub);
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

}
