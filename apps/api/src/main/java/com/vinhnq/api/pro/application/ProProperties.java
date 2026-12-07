package com.vinhnq.api.pro.application;

import java.time.Duration;
import java.time.ZoneId;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Pro tier settings ({@code app.pro.*}).
 * @param adminNotifyEmail where admin notices and the digest go (ADMIN_NOTIFY_EMAIL)
 * @param dailyLimit distinct Pro (access: pro) answers per member per local day (PRO_DAILY_LIMIT)
 * @param dayZone time zone of "a day" for the limit and the alerts
 * @param alertMaxCountries alert when a day's views come from more countries than this
 * @param alertMaxSessions alert when a day's views come from more sessions than this
 * @param burstCount alert when more distinct questions than this are opened within {@code burstWindow}
 * @param viewRetention how long view rows are kept
 * @param hashSecret HMAC key for IP / user-agent / session hashes (PRO_HASH_SECRET; blank = derived)
 * @param requestsPerDay "request Pro" submissions per user per rolling 24 hours
 * @param vietqrBasePayload the owner's static VietQR payload (VIETQR_BASE_PAYLOAD); blank = payments closed
 * @param vietqrAccountName account holder shown next to the QR (VIETQR_ACCOUNT_NAME)
 * @param orderTtl how long an unpaid order stays open
 * @param claimReminderAge PAID_CLAIMED orders older than this go into the admin digest
 * @param webhookEnabled accept bank-feed webhooks (PAYMENT_WEBHOOK_ENABLED)
 * @param webhookSecret HMAC-SHA256 key of the webhook body (PAYMENT_WEBHOOK_SECRET)
 * @param sepayApiKey API key SePay sends as {@code Authorization: Apikey <key>} (SEPAY_API_KEY); blank = SePay webhook off
 * @param sepayAllowedIps client IPs (CF-Connecting-IP) allowed to call the SePay webhook (SEPAY_ALLOWED_IPS,
 *        comma-separated); empty = any IP, the API key alone decides
 */
@ConfigurationProperties("app.pro")
public record ProProperties(String adminNotifyEmail, Integer dailyLimit, ZoneId dayZone, Integer alertMaxCountries,
		Integer alertMaxSessions, Integer burstCount, Duration burstWindow, Duration viewRetention, String hashSecret,
		Integer requestsPerDay, String vietqrBasePayload, String vietqrAccountName, Duration orderTtl,
		Duration claimReminderAge, boolean webhookEnabled, String webhookSecret, String sepayApiKey,
		List<String> sepayAllowedIps) {

	public ProProperties {
		adminNotifyEmail = blank(adminNotifyEmail) ? "contact@steelreed.com" : adminNotifyEmail.strip();
		dailyLimit = dailyLimit == null ? 60 : dailyLimit;
		dayZone = dayZone == null ? ZoneId.of("Asia/Ho_Chi_Minh") : dayZone;
		alertMaxCountries = alertMaxCountries == null ? 2 : alertMaxCountries;
		alertMaxSessions = alertMaxSessions == null ? 4 : alertMaxSessions;
		burstCount = burstCount == null ? 20 : burstCount;
		burstWindow = burstWindow == null ? Duration.ofMinutes(5) : burstWindow;
		viewRetention = viewRetention == null ? Duration.ofDays(90) : viewRetention;
		requestsPerDay = requestsPerDay == null ? 3 : requestsPerDay;
		vietqrBasePayload = blank(vietqrBasePayload) ? null : vietqrBasePayload.strip();
		vietqrAccountName = blank(vietqrAccountName) ? "NGUYEN QUANG VINH" : vietqrAccountName.strip();
		orderTtl = orderTtl == null ? Duration.ofHours(24) : orderTtl;
		sepayApiKey = blank(sepayApiKey) ? null : sepayApiKey.strip();
		sepayAllowedIps = sepayAllowedIps == null ? List.of()
				: sepayAllowedIps.stream().filter(ip -> !blank(ip)).map(String::strip).toList();
		claimReminderAge = claimReminderAge == null ? Duration.ofHours(2) : claimReminderAge;
	}

	private static boolean blank(String value) {
		return value == null || value.isBlank();
	}

}
