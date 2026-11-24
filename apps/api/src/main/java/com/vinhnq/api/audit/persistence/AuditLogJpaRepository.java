package com.vinhnq.api.audit.persistence;

import java.util.List;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface AuditLogJpaRepository extends Repository<AuditLogEntity, Long> {

	/**
	 * Keyset page (newest first by id, served by the primary key): cost stays constant however deep you page,
	 * unlike OFFSET. Rows are {AuditLogEntity, actor email}.
	 */
	@Query("""
			select a, u.email from AuditLogEntity a
			left join AppUserEntity u on u.id = a.actorId
			where (:before is null or a.id < :before)
			order by a.id desc
			""")
	List<Object[]> pageBefore(Long before, Limit limit);

	@Modifying(flushAutomatically = true)
	@Query(nativeQuery = true, value = """
			insert into audit_log (actor_id, action, target, detail, at)
			values (:actorId, :action, :target, cast(:detail as jsonb), now())
			""")
	int append(Long actorId, String action, String target, String detail);

}
