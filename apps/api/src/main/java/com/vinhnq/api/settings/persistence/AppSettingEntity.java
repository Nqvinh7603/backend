package com.vinhnq.api.settings.persistence;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.Immutable;

@Entity
@Immutable
@Table(name = "app_setting")
class AppSettingEntity {

	@Id
	private String key;

	private String value;

	protected AppSettingEntity() {
	}

	String value() {
		return value;
	}

}
