package com.vinhnq.api.settings.persistence;

import com.vinhnq.api.settings.domain.SignupMode;
import com.vinhnq.api.settings.domain.SiteOwner;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class SettingsRepository {

	private static final String SIGNUP_MODE = "signup_mode";

	private static final String OWNER_NAME = "site_owner_name";

	private static final String OWNER_ADDRESS = "site_owner_address";

	private static final String OWNER_TAX_CODE = "site_owner_tax_code";

	private static final String OWNER_PHONE = "site_owner_phone";

	private final AppSettingJpaRepository jpa;

	public SignupMode signupMode() {
		return jpa.findByKey(SIGNUP_MODE).map(s -> SignupMode.valueOf(s.value())).orElse(SignupMode.OPEN);
	}

	public void saveSignupMode(SignupMode mode) {
		jpa.put(SIGNUP_MODE, mode.name());
	}

	public SiteOwner siteOwner() {
		return new SiteOwner(text(OWNER_NAME), text(OWNER_ADDRESS), text(OWNER_TAX_CODE), text(OWNER_PHONE));
	}

	public void saveSiteOwner(SiteOwner owner) {
		jpa.put(OWNER_NAME, owner.name());
		jpa.put(OWNER_ADDRESS, owner.address());
		jpa.put(OWNER_TAX_CODE, owner.taxCode());
		jpa.put(OWNER_PHONE, owner.phone());
	}

	private String text(String key) {
		return jpa.findByKey(key).map(AppSettingEntity::value).orElse("");
	}

}
