package com.vinhnq.api.newsletter.application;

import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.newsletter.domain.UnsubscribeToken;
import com.vinhnq.api.shared.config.AppProperties;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import org.springframework.stereotype.Component;

/** The signed one-click unsubscribe links every consent-based mail carries (footer link and List-Unsubscribe). */
@Component
class UnsubscribeLinks {

	private final NewsletterKey key;

	private final String baseUrl;

	UnsubscribeLinks(NewsletterKey key, AppProperties app) {
		this.key = key;
		this.baseUrl = app.baseUrl();
	}

	/** Footer link: the web page that unsubscribes on open (a POST, so link scanners do not trigger it). */
	String pageUrl(long userId, MailLocale locale) {
		return baseUrl + (locale == MailLocale.EN ? "/en" : "") + "/unsubscribe/?token=" + token(userId);
	}

	/** RFC 8058 target: mail apps POST {@code List-Unsubscribe=One-Click} here. */
	String oneClickUrl(long userId) {
		return baseUrl + "/api/newsletter/unsubscribe?token=" + token(userId);
	}

	String token(long userId) {
		return URLEncoder.encode(UnsubscribeToken.sign(userId, key.bytes()), StandardCharsets.UTF_8);
	}

	java.util.OptionalLong verify(String token) {
		return UnsubscribeToken.verify(token, key.bytes());
	}

}
