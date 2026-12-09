package com.vinhnq.api.user.persistence;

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
			  and (:roleKey is null or u.roleKey = :roleKey)
			  and (:status is null or u.status = :status)
			""")
	Page<AppUserEntity> search(String pattern, String roleKey, UserStatus status, Pageable pageable);

	/** One query per request: {status, role key, comma-separated permission keys}. */
	@Query(nativeQuery = true, value = """
			select u.status, r.key, coalesce(string_agg(rp.permission_key, ','), '')
			from app_user u
			join role r on r.id = u.role_id
			left join role_permission rp on rp.role_id = r.id
			where u.id = :id
			group by u.status, r.key
			""")
	List<Object[]> findAccount(long id);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			insert into app_user (google_sub, email, name, avatar_url, created_at, last_login_at, role_id)
			values (:sub, :email, :name, :avatarUrl, now(), now(), (select id from role where key = 'MEMBER'))
			on conflict (google_sub) do update
			set email = excluded.email, name = excluded.name, avatar_url = excluded.avatar_url,
			    last_login_at = excluded.last_login_at
			""")
	int upsert(String sub, String email, String name, String avatarUrl);

	/** First sign-in with another provider (GitHub) whose verified email is new: no Google identity, no password. */
	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			insert into app_user (google_sub, email, name, avatar_url, created_at, last_login_at, role_id)
			values (null, :email, :name, :avatarUrl, now(), now(), (select id from role where key = 'MEMBER'))
			""")
	int insertProviderUser(String email, String name, String avatarUrl);

	/** Password sign-up: no Google identity yet, never logged in; the ticked box is consent from sign-up. */
	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			insert into app_user (google_sub, email, name, created_at, last_login_at, role_id, locale, notify_new_posts,
			                      marketing_consent_at, marketing_consent_source)
			values (null, :email, :name, now(), now(), (select id from role where key = 'MEMBER'), :locale, :consent,
			        case when :consent then now() end, case when :consent then 'signup_reminder' end)
			""")
	int insertPasswordUser(String email, String name, String locale, boolean consent);

	/**
	 * /me preferences. Switching the newsletter on is an explicit opt-in, so it also records consent (source
	 * settings) when there is none; switching it off only stops new-post mail.
	 */
	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			update app_user set notify_new_posts = :notify, locale = coalesce(:locale, locale),
			    marketing_consent_at = case when :notify then coalesce(marketing_consent_at, now()) else marketing_consent_at end,
			    marketing_consent_source = case when :notify then coalesce(marketing_consent_source, 'settings')
			                                    else marketing_consent_source end,
			    marketing_opt_out_at = case when :notify then null else marketing_opt_out_at end
			where id = :id
			""")
	int updatePreferences(long id, boolean notify, String locale);

	/**
	 * Consent to marketing email. Giving it keeps an earlier consent's time and source, clears the opt-out and turns
	 * the newsletter on when {@code notify}; withdrawing it records the opt-out and turns every marketing mail off,
	 * the newsletter included.
	 */
	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			update app_user set
			    marketing_consent_at = case when :consent then coalesce(marketing_consent_at, now()) end,
			    marketing_consent_source = case when :consent then coalesce(marketing_consent_source, cast(:source as varchar)) end,
			    marketing_opt_out_at = case when :consent then null else now() end,
			    notify_new_posts = case when :consent then (notify_new_posts or :notify) else false end
			where id = :id
			""")
	int setMarketingConsent(long id, boolean consent, String source, boolean notify);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = "update app_user set marketing_prompt_dismissed_at = now() where id = :id")
	int dismissMarketingPrompt(long id);

	/**
	 * Newsletter recipients: opted in, active, and with a proven email (Google, or a verified password); rows
	 * {id, email, name, locale}.
	 */
	@Query(nativeQuery = true, value = """
			select u.id, u.email, u.name, u.locale from app_user u
			where u.notify_new_posts and u.status = 'ACTIVE' and u.email is not null
			  and (u.google_sub is not null
			       or exists (select 1 from password_credential pc where pc.user_id = u.id and pc.verified_at is not null)
			       or exists (select 1 from user_identity ui where ui.user_id = u.id and ui.email_verified))
			order by u.id
			""")
	List<Object[]> findSubscribers();

	@Query(nativeQuery = true, value = """
			select count(*) from app_user u
			where u.notify_new_posts and u.status = 'ACTIVE' and u.email is not null
			  and (u.google_sub is not null
			       or exists (select 1 from password_credential pc where pc.user_id = u.id and pc.verified_at is not null)
			       or exists (select 1 from user_identity ui where ui.user_id = u.id and ui.email_verified))
			""")
	long countSubscribers();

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
	@Query(nativeQuery = true, value = "update app_user set role_id = :roleId where id = :id")
	int updateRole(long id, long roleId);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = "update app_user set status = :status where id = :id")
	int updateStatus(long id, String status);

}
