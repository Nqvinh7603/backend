package com.vinhnq.api.user.persistence;

import com.vinhnq.api.rbac.domain.RoleSummary;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.UserStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.Formula;
import org.hibernate.annotations.Immutable;

/** Read model of app_user; writes are explicit SQL in {@link AppUserJpaRepository}. */
@Entity
@Immutable
@Table(name = "app_user")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Getter
class AppUserEntity {

	@Id
	private Long id;

	@Column(name = "google_sub")
	private String googleSub;

	private String email;

	private String name;

	@Column(name = "avatar_url")
	private String avatarUrl;

	@Column(name = "role_id")
	private long roleId;

	@Formula("(select r.key from role r where r.id = role_id)")
	private String roleKey;

	@Formula("(select r.name from role r where r.id = role_id)")
	private String roleName;

	@Formula("(select r.rank from role r where r.id = role_id)")
	private int roleRank;

	@Enumerated(EnumType.STRING)
	private UserStatus status;

	@Column(name = "created_at")
	private Instant createdAt;

	@Column(name = "last_login_at")
	private Instant lastLoginAt;

	@Formula("exists (select 1 from password_credential pc where pc.user_id = id)")
	private boolean hasPassword;

	@Column(name = "notify_new_posts")
	private boolean notifyNewPosts;

	private String locale;

	@Column(name = "marketing_consent_at")
	private Instant marketingConsentAt;

	@Column(name = "marketing_consent_source")
	private String marketingConsentSource;

	@Column(name = "marketing_opt_out_at")
	private Instant marketingOptOutAt;

	@Column(name = "marketing_prompt_dismissed_at")
	private Instant marketingPromptDismissedAt;

}
