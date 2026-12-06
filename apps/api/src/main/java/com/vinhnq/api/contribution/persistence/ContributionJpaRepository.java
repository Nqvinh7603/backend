package com.vinhnq.api.contribution.persistence;

import com.vinhnq.api.contribution.domain.ContributionStatus;
import com.vinhnq.api.contribution.domain.ContributionType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface ContributionJpaRepository extends Repository<ContributionEntity, UUID> {

	Optional<ContributionEntity> findById(UUID id);

	List<ContributionEntity> findByAuthorIdOrderByCreatedAtDesc(long authorId);

	/**
	 * Rows are {ContributionEntity, author name, author email}; one query per page, no N+1. Pending ones first (the
	 * admin "Nội dung" table pins them), then newest first.
	 */
	@Query(value = """
			select c, u.name, u.email from ContributionEntity c
			left join AppUserEntity u on u.id = c.authorId
			where (:status is null or c.status = :status) and (:type is null or c.type = :type)
			order by case when c.status = com.vinhnq.api.contribution.domain.ContributionStatus.PENDING then 0 else 1 end,
			  c.createdAt desc, c.id
			""", countQuery = """
			select count(c) from ContributionEntity c
			where (:status is null or c.status = :status) and (:type is null or c.type = :type)
			""")
	Page<Object[]> searchWithAuthor(ContributionStatus status, ContributionType type, Pageable pageable);

	@Query("""
			select c from ContributionEntity c
			where c.status = com.vinhnq.api.contribution.domain.ContributionStatus.ACCEPTED
			  and c.type = com.vinhnq.api.contribution.domain.ContributionType.QUESTION
			  and c.postSlug = :postSlug and (:locale is null or c.locale = :locale)
			order by c.reviewedAt desc
			""")
	List<ContributionEntity> findPublicQuestions(String postSlug, String locale);

	/** Serialises submissions of one author for the rest of the transaction (rate-limit check + insert). */
	@Query(nativeQuery = true, value = "select 1 from (select pg_advisory_xact_lock(:key)) as locked")
	int lockAuthor(long key);

	@Query(nativeQuery = true, value = """
			select count(*) from contribution
			where author_id = :authorId and created_at > now() - interval '24 hours'
			""")
	long countLast24Hours(long authorId);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			insert into contribution (id, author_id, type, post_slug, locale, title, body, level, answer, status,
			                          created_at)
			values (:id, :authorId, :type, :postSlug, :locale, :title, :body, :level, :answer, 'PENDING', now())
			""")
	int insert(UUID id, long authorId, String type, String postSlug, String locale, String title, String body,
			String level, String answer);

	/** Only a PENDING contribution can be reviewed, once. */
	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			update contribution
			set status = :status, reviewer_id = :reviewerId, review_note = :note, reviewed_at = now()
			where id = :id and status = 'PENDING'
			""")
	int review(UUID id, String status, long reviewerId, String note);

}
