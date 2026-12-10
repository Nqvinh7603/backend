package com.vinhnq.api.audit.persistence;

import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface AuditLogJpaRepository extends Repository<AuditLogEntity, Long> {

	/**
	 * Numbered page, newest first by id (the primary key keeps the order stable and serves the sort). Rows are
	 * {AuditLogEntity, actor email}; the count needs no join.
	 */
	@Query(value = """
			select a, u.email from AuditLogEntity a
			left join AppUserEntity u on u.id = a.actorId
			order by a.id desc
			""", countQuery = "select count(a) from AuditLogEntity a")
	Page<Object[]> page(Pageable pageable);

	/** Same page, only actions starting with one of five prefixes (pad unused ones with a prefix nothing matches). */
	@Query(value = """
			select a, u.email from AuditLogEntity a
			left join AppUserEntity u on u.id = a.actorId
			where a.action like :p1 or a.action like :p2 or a.action like :p3 or a.action like :p4 or a.action like :p5
			order by a.id desc
			""", countQuery = """
			select count(a) from AuditLogEntity a
			where a.action like :p1 or a.action like :p2 or a.action like :p3 or a.action like :p4 or a.action like :p5
			""")
	Page<Object[]> pageByPrefixes(String p1, String p2, String p3, String p4, String p5, Pageable pageable);

	@Modifying(flushAutomatically = true)
	@Query(nativeQuery = true, value = """
			insert into audit_log (actor_id, action, target, detail, at)
			values (:actorId, :action, :target, cast(:detail as jsonb), now())
			""")
	int append(Long actorId, String action, String target, String detail);

}
