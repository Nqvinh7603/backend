package com.vinhnq.api.mail.application;

import com.vinhnq.api.mail.domain.BulkQuota;
import com.vinhnq.api.mail.persistence.MailOutboxRepository;
import com.vinhnq.api.mail.persistence.MemberMailDayRepository;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** The one place that counts study and marketing mail against the daily caps (senders and dispatcher ask here). */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class MailQuota {

	private final MailOutboxRepository outbox;

	private final MemberMailDayRepository days;

	private final MailProperties properties;

	BulkQuota at(Instant now) {
		Instant since = now.minus(OutboxDispatcher.BULK_WINDOW);
		MemberMailDayRepository.Automated automated = days.automatedSince(since);
		return new BulkQuota(outbox.countBulkSentSince(since), automated.study(), automated.other(),
				properties.bulkDailyCap(), properties.studyReserve(),
				properties.providerDailyLimit() - outbox.countProviderUseSince(since) - properties.providerHeadroom());
	}

}
