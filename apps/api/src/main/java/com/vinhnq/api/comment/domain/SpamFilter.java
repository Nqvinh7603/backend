package com.vinhnq.api.comment.domain;

import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Cheap, deterministic checks run before a comment is stored: at most {@link CommentLimits#MAX_LINKS} links, and no
 * text matching a known spam pattern. Not a classifier: reports and moderators catch the rest.
 */
public final class SpamFilter {

	/** http(s) URLs, bare www. hosts and markdown autolinks all count as links. */
	private static final Pattern LINK = Pattern.compile("(?i)\\bhttps?://|\\bwww\\.[a-z0-9-]+\\.");

	private static final List<Pattern> SPAM = List.of(
			// gambling, adult, pills, crypto and loan pitches (vi + en)
			Pattern.compile("(?i)\\b(casino|bet88|nh[aà] c[aá]i|c[aá] c[uư][oợ]c|x[oổ] s[oố]|l[oô] đ[eề]|porn|xxx|viagra|cialis)\\b"),
			Pattern.compile("(?i)\\b(airdrop|forex signal|crypto signal|double your (money|bitcoin)|vay ti[eề]n nhanh|vay online)\\b"),
			// contact-me funnels used by spam rings
			Pattern.compile("(?i)(t\\.me/|wa\\.me/|zalo\\s*[:.]?\\s*0\\d{8,}|telegram\\s*[:@]\\s*@?\\w{4,})"),
			// link shorteners hide the destination
			Pattern.compile("(?i)\\b(bit\\.ly|tinyurl\\.com|goo\\.gl|cutt\\.ly|shorturl\\.at|is\\.gd)/"),
			// a single character repeated 30+ times
			Pattern.compile("(.)\\1{29,}"));

	private SpamFilter() {
	}

	public static int countLinks(String body) {
		Matcher m = LINK.matcher(body);
		int count = 0;
		while (m.find()) {
			count++;
		}
		return count;
	}

	/** @throws CommentRejectedException with a stable code when the body must not be stored */
	public static void check(String body) {
		if (countLinks(body) > CommentLimits.MAX_LINKS) {
			throw new CommentRejectedException("too_many_links",
					"A comment can contain at most " + CommentLimits.MAX_LINKS + " links");
		}
		String normalized = body.toLowerCase(Locale.ROOT);
		for (Pattern pattern : SPAM) {
			if (pattern.matcher(normalized).find()) {
				throw new CommentRejectedException("spam", "This comment looks like spam");
			}
		}
	}

}
