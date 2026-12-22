package com.vinhnq.api.contribution.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.content.application.ContentStatusService;
import com.vinhnq.api.content.domain.ContentType;
import com.vinhnq.api.contribution.domain.Contribution;
import com.vinhnq.api.contribution.domain.ContributionSearch;
import com.vinhnq.api.contribution.domain.ContributionStatus;
import com.vinhnq.api.contribution.domain.ContributorProgram;
import com.vinhnq.api.contribution.domain.NewContribution;
import com.vinhnq.api.contribution.domain.ProgramInfo;
import com.vinhnq.api.contribution.domain.PublicQuestion;
import com.vinhnq.api.contribution.domain.RateLimitExceededException;
import com.vinhnq.api.contribution.domain.ReviewItem;
import com.vinhnq.api.contribution.domain.SimilarItem;
import com.vinhnq.api.contribution.persistence.ContributionRepository;
import com.vinhnq.api.pro.application.EntitlementService;
import com.vinhnq.api.pro.domain.EntitlementSource;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.shared.domain.ForbiddenException;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.domain.PageResult;
import com.vinhnq.api.shared.domain.ShortName;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Reader feedback and suggested interview questions, reviewed by EDITOR+, and the contributor program: a member
 * sends a real interview question or a post under the contributor terms; accepting it adds
 * {@link ContributorProgram#REWARD_DAYS} days of Pro once and mails the author.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ContributionService {

	/** pg_trgm similarity from which a title counts as a possible duplicate. */
	static final double SIMILAR_THRESHOLD = 0.4;

	static final int SIMILAR_LIMIT = 5;

	private final ContributionRepository contributions;

	private final UserService users;

	private final AuditService audit;

	private final EntitlementService entitlements;

	private final ContentStatusService content;

	private final ContributionMails mails;

	@Transactional
	public Contribution submit(long authorId, NewContribution contribution) {
		if (contributions.lockAndCountLast24Hours(authorId) >= NewContribution.MAX_PER_DAY) {
			throw new RateLimitExceededException(NewContribution.MAX_PER_DAY);
		}
		if (contribution.isProgram()) {
			if (!ContributorProgram.TERMS_VERSION.equals(contribution.termsVersion())) {
				throw new InvalidInputException("The contributor terms changed: reload the page and accept them again");
			}
			if (contributions.countPendingProgram(authorId) >= ContributorProgram.MAX_PENDING) {
				throw RateLimitExceededException.pending(ContributorProgram.MAX_PENDING);
			}
		}
		return contributions.insert(authorId, contribution);
	}

	@Transactional(readOnly = true)
	public ProgramInfo programInfo(long authorId) {
		AppUser user = users.requireById(authorId);
		return new ProgramInfo(ContributorProgram.TERMS_VERSION, ShortName.of(user.name()),
				(int) contributions.countPendingProgram(authorId), ContributorProgram.MAX_PENDING,
				ContributorProgram.REWARD_DAYS);
	}

	@Transactional(readOnly = true)
	public List<Contribution> mine(long authorId) {
		return contributions.findByAuthor(authorId);
	}

	@Transactional(readOnly = true)
	public PageResult<ReviewItem> search(ContributionSearch search) {
		return contributions.search(search);
	}

	/**
	 * Accepts or rejects a PENDING contribution, once. Rejecting a program item needs a reason (the author sees it).
	 * Accepting a program item grants the Pro days and queues the mail in the same transaction; the
	 * {@code rewarded_at} mark makes the grant happen at most once. Someone else accepts a reviewer's own item, except
	 * for the OWNER; rejecting one's own is fine.
	 */
	@Transactional
	public Contribution review(long reviewerId, UUID id, ContributionStatus decision, String note) {
		if (decision == ContributionStatus.PENDING) {
			throw new InvalidInputException("status must be ACCEPTED or REJECTED");
		}
		Contribution current = contributions.findById(id)
			.orElseThrow(() -> new NotFoundException("No contribution " + id));
		if (decision == ContributionStatus.ACCEPTED && current.authorId() == reviewerId
				&& !users.requireById(reviewerId).role().isOwner()) {
			throw new ForbiddenException("Another reviewer has to accept your own contribution");
		}
		String reason = note == null || note.isBlank() ? null : note.strip();
		if (current.isProgram() && decision == ContributionStatus.REJECTED && reason == null) {
			throw new InvalidInputException("A reason is required to reject a contribution");
		}
		if (!contributions.review(id, decision, reviewerId, reason)) {
			throw new ConflictException("Contribution was already reviewed (" + current.status() + ")");
		}
		Map<String, Object> detail = new HashMap<>(Map.of("status", decision));
		if (reason != null) {
			detail.put("note", reason);
		}
		if (decision == ContributionStatus.ACCEPTED && reward(current)) {
			detail.put("rewardDays", ContributorProgram.REWARD_DAYS);
		}
		audit.record(reviewerId, "contribution.review", "contribution:" + id, detail);
		return contributions.findById(id).orElseThrow();
	}

	/** @return whether the Pro days were granted now (false: not a program item, or already rewarded) */
	private boolean reward(Contribution accepted) {
		if (!accepted.isProgram() || !contributions.markRewarded(accepted.id())) {
			return false;
		}
		entitlements.grantDays(accepted.authorId(), EntitlementSource.CONTRIBUTION, ContributorProgram.REWARD_DAYS,
				"contribution:" + accepted.id());
		mails.accepted(users.requireById(accepted.authorId()), accepted.title(), ContributorProgram.REWARD_DAYS);
		return true;
	}

	/** Records which content item an accepted contribution became (after the Markdown is in the repo). */
	@Transactional
	public Contribution setContentSlug(long reviewerId, UUID id, String slug) {
		Contribution current = contributions.findById(id)
			.orElseThrow(() -> new NotFoundException("No contribution " + id));
		String value = slug == null || slug.isBlank() ? null : slug.strip();
		if (!contributions.setContentSlug(id, value)) {
			throw new ConflictException("Only an accepted contribution gets a content slug (" + current.status() + ")");
		}
		audit.record(reviewerId, "contribution.content_slug", "contribution:" + id,
				value == null ? Map.of() : Map.of("slug", value));
		return contributions.findById(id).orElseThrow();
	}

	/** Duplicate hints: existing questions / posts and other contributions with a close title, best first. */
	@Transactional(readOnly = true)
	public List<SimilarItem> similar(UUID id) {
		Contribution current = contributions.findById(id)
			.orElseThrow(() -> new NotFoundException("No contribution " + id));
		List<SimilarItem> items = new ArrayList<>();
		content.similarTitles(current.title(), SIMILAR_THRESHOLD, SIMILAR_LIMIT)
			.forEach(m -> items.add(m.type() == ContentType.POST ? new SimilarItem("post", m.slug(), null, m.title(), m.score())
					: new SimilarItem("question", m.slug(), m.group(), m.title(), m.score())));
		items.addAll(contributions.similarTitles(id, current.title(), SIMILAR_THRESHOLD, SIMILAR_LIMIT));
		return items.stream()
			.sorted(Comparator.comparingDouble(SimilarItem::score).reversed())
			.limit(SIMILAR_LIMIT * 2L)
			.toList();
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
