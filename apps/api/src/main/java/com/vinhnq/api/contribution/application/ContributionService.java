package com.vinhnq.api.contribution.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.contribution.domain.Contribution;
import com.vinhnq.api.contribution.domain.ContributionSearch;
import com.vinhnq.api.contribution.domain.ContributionStatus;
import com.vinhnq.api.contribution.domain.NewContribution;
import com.vinhnq.api.contribution.domain.PublicQuestion;
import com.vinhnq.api.contribution.domain.RateLimitExceededException;
import com.vinhnq.api.contribution.domain.ReviewItem;
import com.vinhnq.api.contribution.persistence.ContributionRepository;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.domain.PageResult;
import com.vinhnq.api.user.application.UserService;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Reader feedback and suggested interview questions, reviewed by EDITOR+. */
@Service
public class ContributionService {

	private final ContributionRepository contributions;

	private final UserService users;

	private final AuditService audit;

	ContributionService(ContributionRepository contributions, UserService users, AuditService audit) {
		this.contributions = contributions;
		this.users = users;
		this.audit = audit;
	}

	@Transactional
	public Contribution submit(long authorId, NewContribution contribution) {
		if (contributions.lockAndCountLast24Hours(authorId) >= NewContribution.MAX_PER_DAY) {
			throw new RateLimitExceededException(NewContribution.MAX_PER_DAY);
		}
		return contributions.insert(authorId, contribution);
	}

	@Transactional(readOnly = true)
	public List<Contribution> mine(long authorId) {
		return contributions.findByAuthor(authorId);
	}

	@Transactional(readOnly = true)
	public PageResult<ReviewItem> search(ContributionSearch search) {
		return contributions.search(search);
	}

	@Transactional
	public Contribution review(long reviewerId, UUID id, ContributionStatus decision, String note) {
		if (decision == ContributionStatus.PENDING) {
			throw new InvalidInputException("status must be ACCEPTED or REJECTED");
		}
		Contribution current = contributions.findById(id)
			.orElseThrow(() -> new NotFoundException("No contribution " + id));
		if (!contributions.review(id, decision, reviewerId, note)) {
			throw new ConflictException("Contribution was already reviewed (" + current.status() + ")");
		}
		Map<String, Object> detail = new HashMap<>(Map.of("status", decision));
		if (note != null) {
			detail.put("note", note);
		}
		audit.record(reviewerId, "contribution.review", "contribution:" + id, detail);
		return contributions.findById(id).orElseThrow();
	}

	@Transactional(readOnly = true)
	public List<PublicQuestion> publicQuestions(String postSlug, String locale) {
		List<Contribution> accepted = contributions.findPublicQuestions(postSlug, locale);
		Set<Long> authorIds = accepted.stream().map(Contribution::authorId).collect(Collectors.toSet());
		Map<Long, String> names = users.firstNames(authorIds);
		return accepted.stream()
			.map(c -> new PublicQuestion(c.id(), c.title(), c.body(), c.answer(), c.level(), names.get(c.authorId()),
					c.reviewedAt()))
			.toList();
	}

}
