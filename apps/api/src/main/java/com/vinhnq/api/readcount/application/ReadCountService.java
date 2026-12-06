package com.vinhnq.api.readcount.application;

import com.vinhnq.api.content.application.ContentStatusService;
import com.vinhnq.api.readcount.domain.ReaderAgent;
import com.vinhnq.api.readcount.persistence.ReadCountRepository;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HexFormat;
import java.util.Map;
import java.util.regex.Pattern;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Per-post read counter. The post page sends one beacon after the reader stayed or scrolled (HTML is edge-cached, so
 * the server never sees the view itself); a reader counts once per post and Vietnam day. Bots (by User-Agent), unknown
 * slugs and addresses past their daily cap are dropped silently. Totals are rolled up by {@link ReadCountJob}.
 */
@Service
public class ReadCountService {

	static final ZoneId DAY_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

	private static final Pattern SLUG = Pattern.compile("[a-z0-9][a-z0-9-]{0,199}");

	private static final Pattern VISITOR = Pattern.compile("[A-Za-z0-9_-]{8,64}");

	/** What happened to one beacon (for tests and logs; the endpoint always answers 204). */
	public enum Outcome {

		COUNTED, ALREADY_COUNTED, BOT, UNKNOWN_POST, IP_CAP

	}

	private final ReadCountRepository reads;

	private final ContentStatusService content;

	private final ReadCountProperties properties;

	private final byte[] key;

	ReadCountService(ReadCountRepository reads, ContentStatusService content, ReadCountProperties properties,
			@Value("${app.internal.content-token:}") String contentToken) {
		this.reads = reads;
		this.content = content;
		this.properties = properties;
		String secret = contentToken == null || contentToken.isBlank() ? "steelreed-dev" : contentToken;
		try {
			this.key = MessageDigest.getInstance("SHA-256")
				.digest(("post-read-hash:" + secret).getBytes(StandardCharsets.UTF_8));
		}
		catch (GeneralSecurityException e) {
			throw new IllegalStateException(e);
		}
	}

	/**
	 * @param visitorId random id the browser keeps for this site (any malformed value falls back to IP + User-Agent)
	 */
	@Transactional
	public Outcome record(String slug, String visitorId, String ip, String userAgent, Instant now) {
		if (!ReaderAgent.isReader(userAgent)) {
			return Outcome.BOT;
		}
		if (slug == null || !SLUG.matcher(slug).matches() || !content.isPost(slug)) {
			return Outcome.UNKNOWN_POST;
		}
		LocalDate day = LocalDate.ofInstant(now, DAY_ZONE);
		String address = ip == null ? "none" : ip;
		// The day is part of every hash: rows of different days cannot be linked to the same reader.
		String ipHash = hash(day + ":ip:" + address);
		if (reads.countedFromIp(day, ipHash) >= properties.ipDailyCap()) {
			return Outcome.IP_CAP;
		}
		String visitor = visitorId != null && VISITOR.matcher(visitorId).matches() ? "v:" + visitorId
				: "a:" + address + "|" + userAgent;
		return reads.insert(slug, day, hash(day + ":" + visitor), ipHash, now) ? Outcome.COUNTED
				: Outcome.ALREADY_COUNTED;
	}

	/** Totals the public endpoint lists (only posts with at least {@code app.read-count.public-min} reads). */
	@Transactional(readOnly = true)
	public Map<String, Long> totals() {
		return reads.totals(properties.publicMin());
	}

	private String hash(String value) {
		try {
			Mac mac = Mac.getInstance("HmacSHA256");
			mac.init(new SecretKeySpec(key, "HmacSHA256"));
			return HexFormat.of().formatHex(mac.doFinal(value.getBytes(StandardCharsets.UTF_8)));
		}
		catch (GeneralSecurityException e) {
			throw new IllegalStateException(e);
		}
	}

}
