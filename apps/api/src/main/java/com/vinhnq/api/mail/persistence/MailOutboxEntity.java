package com.vinhnq.api.mail.persistence;

import com.vinhnq.api.mail.domain.MailMessage;
import com.vinhnq.api.mail.domain.OutboxMail;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.Immutable;

@Entity
@Immutable
@Table(name = "mail_outbox")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
class MailOutboxEntity {

	@Id
	private Long id;

	private String kind;

	private String recipient;

	private String subject;

	@Column(name = "html_body")
	private String htmlBody;

	@Column(name = "text_body")
	private String textBody;

	private int attempts;

	@Column(name = "list_unsubscribe")
	private String listUnsubscribe;

	@Column(name = "user_id")
	private Long userId;

	OutboxMail toDomain() {
		return new OutboxMail(id, new MailMessage(kind, recipient, subject, htmlBody, textBody, listUnsubscribe), attempts,
				userId);
	}

}
