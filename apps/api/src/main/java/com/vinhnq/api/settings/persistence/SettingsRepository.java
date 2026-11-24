package com.vinhnq.api.settings.persistence;

import com.vinhnq.api.settings.domain.SignupMode;
import org.springframework.stereotype.Repository;

@Repository
public class SettingsRepository {

	private static final String SIGNUP_MODE = "signup_mode";

	private final AppSettingJpaRepository jpa;

	SettingsRepository(AppSettingJpaRepository jpa) {
		this.jpa = jpa;
	}

	public SignupMode signupMode() {
		return jpa.findByKey(SIGNUP_MODE).map(s -> SignupMode.valueOf(s.value())).orElse(SignupMode.OPEN);
	}

	public void saveSignupMode(SignupMode mode) {
		jpa.put(SIGNUP_MODE, mode.name());
	}

}
