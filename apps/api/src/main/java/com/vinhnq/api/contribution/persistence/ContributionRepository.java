package com.vinhnq.api.contribution.persistence;

import com.vinhnq.api.contribution.domain.Contribution;
import com.vinhnq.api.contribution.domain.ContributionSearch;
import com.vinhnq.api.contribution.domain.ContributionStatus;
import com.vinhnq.api.contribution.domain.NewContribution;
import com.vinhnq.api.contribution.domain.ReviewItem;
import com.vinhnq.api.shared.domain.PageResult;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ContributionRepository {

	/** Namespace for the per-author advisory lock key. */
	private static final long LOCK_NAMESPACE = 0x0C0B_0000_0000_0000L;

	private final ContributionJpaRepository jpa;

	/** Must run inside a transaction; the lock is released at commit. */
	public long lockAndCountLast24Hours(long authorId) {
		jpa.lockAuthor(LOCK_NAMESPACE | authorId);
		return jpa.countLast24Hours(authorId);
	}

	public Contribution insert(long authorId, NewContribution c) {
		UUID id = UUID.randomUUID();
		jpa.insert(id, authorId, c.type().name(), c.postSlug(), c.locale(), c.title(), c.body(), c.level(),
				c.answer());
		return findById(id).orElseThrow();
	}

	public Optional<Contribution> findById(UUID id) {
		return jpa.findById(id).map(ContributionEntity::toDomain);
	}

	public List<Contribution> findByAuthor(long authorId) {
		return jpa.findByAuthorIdOrderByCreatedAtDesc(authorId).stream().map(ContributionEntity::toDomain).toList();
	}

	public PageResult<ReviewItem> search(ContributionSearch search) {
		Page<Object[]> page = jpa.searchWithAuthor(search.status(), search.type(),
				PageRequest.of(search.page(), search.size()));
		return new PageResult<>(page.map(ContributionRepository::toReviewItem).getContent(), search.page(),
				search.size(), page.getTotalElements());
	}

	private static ReviewItem toReviewItem(Object[] row) {
		return new ReviewItem(((ContributionEntity) row[0]).toDomain(), (String) row[1], (String) row[2]);
	}

	public List<Contribution> findPublicQuestions(String postSlug, String locale) {
		return jpa.findPublicQuestions(postSlug, locale).stream().map(ContributionEntity::toDomain).toList();
	}

	public boolean review(UUID id, ContributionStatus status, long reviewerId, String note) {
		return jpa.review(id, status.name(), reviewerId, note) == 1;
	}

}
