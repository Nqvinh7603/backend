package com.vinhnq.api.credentials.persistence;

import com.vinhnq.api.credentials.domain.Credential;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import org.hibernate.annotations.Immutable;

@Entity
@Immutable
@Table(name = "password_credential")
class PasswordCredentialEntity {

	@Id
	@Column(name = "user_id")
	private Long userId;

	@Column(name = "password_hash")
	private String passwordHash;

	@Column(name = "verified_at")
	private Instant verifiedAt;

	protected PasswordCredentialEntity() {
	}

	Credential toDomain() {
		return new Credential(userId, passwordHash, verifiedAt);
	}

}
