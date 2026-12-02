package com.vinhnq.api.settings.persistence;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.Immutable;

@Entity
@Immutable
@Table(name = "app_setting")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
class AppSettingEntity {

	@Id
	private String key;

	private String value;

	String value() {
		return value;
	}

}
