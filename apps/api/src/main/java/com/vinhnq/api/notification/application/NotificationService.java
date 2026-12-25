package com.vinhnq.api.notification.application;

import com.vinhnq.api.notification.domain.Category;
import com.vinhnq.api.notification.domain.NewNotification;
import com.vinhnq.api.notification.domain.Notification;
import com.vinhnq.api.notification.persistence.NotificationRepository;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.realtime.LiveEvents;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/** The member's own notifications: every call is limited to {@code userId}, another member's id changes nothing. */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class NotificationService {

	static final Duration KEEP = Duration.ofDays(90);

	static final int PAGE_SIZE = 20;

	/** One more than the badge can show. */
	static final int COUNT_CAP = 100;

	private final NotificationRepository notifications;

	private final LiveEvents live;

	private final Clock clock;

	/** {@code next}: pass as {@code before} for the following page, null on the last one. */
	public record Listing(List<Notification> items, Long next, int unread) {
	}

	/**
	 * The open pages hear of it after the commit and read what it is from the API. Sent straight from the transaction, not
	 * through a transactional event listener: that records every event and needs a second database connection each time.
	 */
	@Transactional(propagation = Propagation.MANDATORY)
	public void add(long userId, NewNotification notification) {
		notifications.add(userId, notification, clock.instant())
			.ifPresent(id -> TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
				@Override
				public void afterCommit() {
					live.toUser(userId, "notification", Map.of("id", id));
				}
			}));
	}

	@Transactional(readOnly = true)
	public Listing list(long userId, Long before, boolean unreadOnly) {
		List<Notification> rows = notifications.page(userId, before, unreadOnly, PAGE_SIZE + 1);
		boolean hasMore = rows.size() > PAGE_SIZE;
		List<Notification> items = hasMore ? rows.subList(0, PAGE_SIZE) : rows;
		return new Listing(items, hasMore ? items.getLast().id() : null, unread(userId));
	}

	@Transactional(readOnly = true)
	public int unread(long userId) {
		return notifications.countUnread(userId, COUNT_CAP);
	}

	@Transactional
	public void markRead(long userId, long id) {
		notifications.markRead(userId, id, clock.instant());
	}

	@Transactional
	public void markAllRead(long userId, long upTo) {
		notifications.markAllRead(userId, upTo, clock.instant());
	}

	@Transactional
	public void delete(long userId, long id) {
		notifications.delete(userId, id);
	}

	@Transactional(readOnly = true)
	public Set<Category> muted(long userId) {
		return notifications.muted(userId);
	}

	@Transactional
	public void setMuted(long userId, Category category, boolean muted) {
		if (!category.canMute()) {
			throw new InvalidInputException("Account notifications stay on");
		}
		notifications.setMuted(userId, category, muted);
	}

	@Transactional
	public int purge() {
		return notifications.purgeBefore(clock.instant().minus(KEEP));
	}

}
