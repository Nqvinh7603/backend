package com.vinhnq.api.credentials.persistence;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.Immutable;

@Entity
@Immutable
@Table(name = "login_attempt")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
class LoginAttemptEntity {

	@Id
	private Long id;
}
