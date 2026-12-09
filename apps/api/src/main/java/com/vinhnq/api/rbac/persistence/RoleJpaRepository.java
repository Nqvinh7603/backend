package com.vinhnq.api.rbac.persistence;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface RoleJpaRepository extends Repository<RoleEntity, Long> {

	Optional<RoleEntity> findById(Long id);

	Optional<RoleEntity> findByKey(String key);

	@Query("select r from RoleEntity r order by r.rank desc, r.id")
	List<RoleEntity> findAllByRank();

	@Query(nativeQuery = true, value = "select permission_key from role_permission where role_id = :roleId")
	List<String> permissionKeys(long roleId);

	/** Rows are {role_id, permission_key}. */
	@Query(nativeQuery = true, value = "select role_id, permission_key from role_permission")
	List<Object[]> allPermissionKeys();

	/** Rows are {role_id, count}. */
	@Query(nativeQuery = true, value = "select role_id, count(*) from app_user group by role_id")
	List<Object[]> memberCounts();

	@Query(nativeQuery = true, value = "select count(*) from app_user where role_id = :roleId")
	long countMembers(long roleId);

	@Query(nativeQuery = true, value = """
			select count(*) from invite
			where role_id = :roleId and accepted_at is null and revoked_at is null and expires_at > now()
			""")
	long countPendingInvites(long roleId);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			insert into role (key, name, description, rank, system) values (:key, :name, :description, :rank, false)
			""")
	int insert(String key, String name, String description, int rank);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			update role set name = :name, description = :description, rank = :rank, updated_at = now() where id = :id
			""")
	int update(long id, String name, String description, int rank);

	@Modifying(flushAutomatically = true)
	@Query(nativeQuery = true, value = "delete from role_permission where role_id = :roleId")
	int clearPermissions(long roleId);

	@Modifying(flushAutomatically = true)
	@Query(nativeQuery = true,
			value = "insert into role_permission (role_id, permission_key) values (:roleId, :permissionKey)")
	int addPermission(long roleId, String permissionKey);

	@Query(nativeQuery = true, value = """
			select count(*) from app_user u join role_permission rp on rp.role_id = u.role_id
			where rp.permission_key = :permissionKey and u.status = 'ACTIVE'
			""")
	long countActiveHolders(String permissionKey);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = "delete from role where id = :id and not system")
	int delete(long id);

}
