package com.vinhnq.api.credentials.persistence;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.Immutable;

@Entity
@Immutable
@Table(name = "login_attempt")
class LoginAttemptEntity {

	@Id
	private Long id;

	protected LoginAttemptEntity() {
	}

}
