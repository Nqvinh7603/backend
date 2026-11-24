package com.vinhnq.api.user.persistence;

import com.vinhnq.api.user.domain.Role;
import com.vinhnq.api.user.domain.UserStatus;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface AppUserJpaRepository extends Repository<AppUserEntity, Long> {

	Optional<AppUserEntity> findById(Long id);

	Optional<AppUserEntity> findByGoogleSub(String googleSub);

	List<AppUserEntity> findByIdIn(Collection<Long> ids);

	@Query("select u from AppUserEntity u where lower(u.email) = :email")
	Optional<AppUserEntity> findByEmailLower(String email);

	@Query(nativeQuery = true,
			value = "select exists (select 1 from app_user where lower(email) = :email and status = 'ACTIVE')")
	boolean existsActiveWithEmail(String email);

	@Query("""
			select u from AppUserEntity u
			where (:pattern is null or lower(u.email) like :pattern or lower(u.name) like :pattern)
			  and (:role is null or u.role = :role)
			  and (:status is null or u.status = :status)
			""")
	Page<AppUserEntity> search(String pattern, Role role, UserStatus status, Pageable pageable);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			insert into app_user (google_sub, email, name, avatar_url, created_at, last_login_at)
			values (:sub, :email, :name, :avatarUrl, now(), now())
			on conflict (google_sub) do update
			set email = excluded.email, name = excluded.name, avatar_url = excluded.avatar_url,
			    last_login_at = excluded.last_login_at
			""")
	int upsert(String sub, String email, String name, String avatarUrl);

	/** Password sign-up: no Google identity yet, never logged in. */
	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			insert into app_user (google_sub, email, name, created_at, last_login_at)
			values (null, :email, :name, now(), now())
			""")
	int insertPasswordUser(String email, String name);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = "update app_user set google_sub = :sub where id = :id and google_sub is null")
	int linkGoogle(long id, String sub);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = "update app_user set last_login_at = now() where id = :id")
	int touchLogin(long id);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = "update app_user set name = :name where id = :id")
	int rename(long id, String name);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = "update app_user set role = :role where id = :id")
	int updateRole(long id, String role);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = "update app_user set status = :status where id = :id")
	int updateStatus(long id, String status);

}
