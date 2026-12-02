package com.vinhnq.api.credentials.persistence;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.Immutable;

@Entity
@Immutable
@Table(name = "auth_token")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
class AuthTokenEntity {

	@Id
	private UUID id;

	@Column(name = "user_id")
	private long userId;

	long userId() {
		return userId;
	}

}
