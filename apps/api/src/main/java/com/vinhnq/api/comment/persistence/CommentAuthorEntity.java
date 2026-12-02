package com.vinhnq.api.comment.persistence;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.Formula;
import org.hibernate.annotations.Immutable;

/** The columns of app_user a thread or the moderation queue shows; read-only (the user feature owns the table). */
@Entity(name = "CommentAuthorEntity")
@Immutable
@Table(name = "app_user")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
class CommentAuthorEntity {

	@Id
	Long id;

	String name;

	String email;

	@Column(name = "avatar_url")
	String avatarUrl;

	String username;

	@Column(name = "profile_public")
	boolean profilePublic;

	@Formula("(select r.rank from role r where r.id = role_id)")
	int rank;
}
