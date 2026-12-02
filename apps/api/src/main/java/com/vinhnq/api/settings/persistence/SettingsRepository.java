package com.vinhnq.api.settings.persistence;

import com.vinhnq.api.settings.domain.SignupMode;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class SettingsRepository {

	private static final String SIGNUP_MODE = "signup_mode";

	private final AppSettingJpaRepository jpa;

	public SignupMode signupMode() {
		return jpa.findByKey(SIGNUP_MODE).map(s -> SignupMode.valueOf(s.value())).orElse(SignupMode.OPEN);
	}

	public void saveSignupMode(SignupMode mode) {
		jpa.put(SIGNUP_MODE, mode.name());
	}

}
