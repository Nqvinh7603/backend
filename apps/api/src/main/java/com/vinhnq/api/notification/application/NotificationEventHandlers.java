package com.vinhnq.api.notification.application;

import com.vinhnq.api.comment.domain.CommentPosted;
import com.vinhnq.api.mail.domain.MailDelivered;
import com.vinhnq.api.notification.domain.Category;
import com.vinhnq.api.notification.domain.MailNotices;
import com.vinhnq.api.notification.domain.NewNotification;
import com.vinhnq.api.notification.persistence.NotificationRepository;
import com.vinhnq.api.notification.persistence.NotificationRepository.Reader;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.modulith.events.ApplicationModuleListener;
import org.springframework.stereotype.Component;

/**
 * What rings the bell. After the commit of what happened, in its own transaction, handed out again on restart if it did
 * not finish: a problem here never undoes a mail or a comment, and {@code source_key} keeps a retry from ringing twice.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class NotificationEventHandlers {

	private final NotificationService notifications;

	private final NotificationRepository readers;

	/** Same subject and same link as the mail. Mail to the admin address goes to the site owner's bell. */
	@ApplicationModuleListener
	void on(MailDelivered batch) {
		batch.mails().forEach(this::ring);
	}

	private void ring(MailDelivered.Item mail) {
		Category category = MailNotices.categoryOf(mail.kind()).orElse(null);
		if (category == null) {
			return;
		}
		NewNotification notification = new NewNotification(category, mail.kind(), mail.subject(), null, mail.path(), null,
				"mail:" + mail.mailId());
		if (category == Category.STAFF) {
			readers.owners().forEach(owner -> notifications.add(owner.id(), notification));
			return;
		}
		Optional<Reader> reader = mail.userId() == null ? readers.readerByEmail(mail.recipient())
				: readers.reader(mail.userId());
		reader.ifPresent(member -> notifications.add(member.id(), notification));
	}

	/** Everyone else in the exchange; the owner hears about every new comment. */
	@ApplicationModuleListener
	void on(CommentPosted comment) {
		for (long id : comment.others()) {
			readers.reader(id).ifPresent(reader -> notifications.add(id, reply(comment, reader)));
		}
		for (Reader owner : readers.owners()) {
			if (owner.id() != comment.authorId() && !comment.others().contains(owner.id())) {
				notifications.add(owner.id(), newComment(comment, owner));
			}
		}
	}

	private static NewNotification reply(CommentPosted c, Reader reader) {
		String title = isEnglish(reader) ? name(c, "Someone") + " replied to a thread you are in"
				: name(c, "Một bạn") + " trả lời trong bình luận của bạn";
		return comment(Category.COMMUNITY, "comment_reply", title, c, reader);
	}

	private static NewNotification newComment(CommentPosted c, Reader reader) {
		String title = isEnglish(reader) ? "New comment from " + name(c, "a member")
				: "Bình luận mới từ " + name(c, "một thành viên");
		return comment(Category.STAFF, "comment_new", title, c, reader);
	}

	private static NewNotification comment(Category category, String kind, String title, CommentPosted c, Reader reader) {
		return new NewNotification(category, kind, title, c.excerpt(), (isEnglish(reader) ? "/en" : "") + c.path(),
				c.commentId(), "comment:" + c.commentId());
	}

	private static String name(CommentPosted c, String fallback) {
		return c.authorName() == null ? fallback : c.authorName();
	}

	private static boolean isEnglish(Reader reader) {
		return "en".equals(reader.locale());
	}

}
