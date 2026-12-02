package com.vinhnq.api.settings.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.settings.domain.SignupMode;
import com.vinhnq.api.settings.persistence.SettingsRepository;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class SettingsService {

	private final SettingsRepository settings;

	private final AuditService audit;

	@Transactional(readOnly = true)
	public SignupMode signupMode() {
		return settings.signupMode();
	}

	@Transactional
	public SignupMode changeSignupMode(long actorId, SignupMode mode) {
		SignupMode previous = settings.signupMode();
		if (previous != mode) {
			settings.saveSignupMode(mode);
			audit.record(actorId, "settings.change", "setting:signup_mode", Map.of("from", previous, "to", mode));
		}
		return mode;
	}

}
