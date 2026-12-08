package com.vinhnq.api.activation.application;

import com.vinhnq.api.activation.domain.FunnelEvent;
import com.vinhnq.api.activation.domain.FunnelReport;
import com.vinhnq.api.activation.persistence.FunnelRepository;
import com.vinhnq.api.shared.config.InternalProperties;
import com.vinhnq.api.shared.security.Impersonation;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HexFormat;
import java.util.List;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Conversion funnel (05/12/2026): signup → onboarding → Pro trial → upsell → checkout → order created / claimed /
 * confirmed. Each event counts once per subject (member, or a keyed hash for a guest), detail and Vietnam day. Always
 * its own transaction: it is called right after other commits, and a lost count must never undo the member's action.
 */
@Service
public class FunnelService {

	public static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

	private final FunnelRepository funnel;

	private final byte[] hashKey;

	private final Clock clock = Clock.systemUTC();

	FunnelService(FunnelRepository funnel, InternalProperties internal) {
		this.funnel = funnel;
		String secret = internal.enabled() ? internal.contentToken() : "steelreed-funnel";
		this.hashKey = ("funnel:" + secret).getBytes(StandardCharsets.UTF_8);
	}

	@Transactional(propagation = Propagation.REQUIRES_NEW)
	public boolean record(long userId, FunnelEvent event, String detail) {
		return record(userId, event, detail, clock.instant());
	}

	/** {@code now} is a parameter so tests can cross Vietnam midnight. */
	@Transactional(propagation = Propagation.REQUIRES_NEW)
	public boolean record(long userId, FunnelEvent event, String detail, Instant now) {
		if (Impersonation.active()) {
			// The owner signed in as this member: their clicks are not the member's funnel.
			return false;
		}
		return funnel.record(day(now), event.key(), FunnelEvent.detail(detail), "u:" + userId, userId);
	}

	/** A guest, known only by a key the caller derives (IP and user agent); stored as a keyed hash, never raw. */
	@Transactional(propagation = Propagation.REQUIRES_NEW)
	public boolean recordGuest(String guestKey, FunnelEvent event, String detail) {
		LocalDate day = day(clock.instant());
		return funnel.record(day, event.key(), FunnelEvent.detail(detail), "a:" + hash(day + "\n" + guestKey), null);
	}

	/**
	 * A guest seen directly by the API (no web proxy in between): once per address + user agent, detail and day, and at
	 * most {@code dailyCap} rows per address and day for this event, so one address cannot inflate the count by
	 * rotating user agents. Subject {@code a:<address hash>.<address + agent hash>}: both keyed and salted with the day,
	 * so the raw address is never stored and rows of different days cannot be linked. @return true when a row was added
	 */
	@Transactional(propagation = Propagation.REQUIRES_NEW)
	public boolean recordGuest(String ip, String userAgent, FunnelEvent event, String detail, int dailyCap) {
		LocalDate day = day(clock.instant());
		String address = "a:" + hash(day + "\nip\n" + ip).substring(0, 16) + ".";
		if (funnel.countSubjects(day, event.key(), address) >= dailyCap) {
			return false;
		}
		String subject = address + hash(day + "\n" + ip + "\n" + userAgent).substring(0, 24);
		return funnel.record(day, event.key(), FunnelEvent.detail(detail), subject, null);
	}

	@Transactional(readOnly = true)
	public FunnelReport report() {
		LocalDate today = day(clock.instant());
		List<FunnelReport.Row> rows = funnel.counts(today);
		return new FunnelReport(rows.stream().filter(r -> r.detail() == null).toList(),
				rows.stream().filter(r -> r.detail() != null).toList(), funnel.daily(today));
	}

	private static LocalDate day(Instant now) {
		return LocalDate.ofInstant(now, ZONE);
	}

	private String hash(String value) {
		try {
			Mac mac = Mac.getInstance("HmacSHA256");
			mac.init(new SecretKeySpec(hashKey, "HmacSHA256"));
			return HexFormat.of().formatHex(mac.doFinal(value.getBytes(StandardCharsets.UTF_8)), 0, 24);
		}
		catch (GeneralSecurityException ex) {
			throw new IllegalStateException(ex);
		}
	}

}
