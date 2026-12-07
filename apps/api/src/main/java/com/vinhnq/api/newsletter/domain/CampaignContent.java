package com.vinhnq.api.newsletter.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * What a campaign says. POST carries the {@link PostAnnouncement}; OFFER and ANNOUNCEMENT carry {@code copies} by
 * locale ({@code vi} required, {@code en} optional: English readers fall back to Vietnamese) and, for an announcement,
 * an optional site-relative button target {@code ctaPath}.
 */
public record CampaignContent(Map<String, Copy> copies, String ctaPath, PostAnnouncement post) {

	private static final Pattern PATH = Pattern.compile("/[A-Za-z0-9._~/?=&%-]{0,300}");

	/**
	 * @param body short Markdown ({@code MailMarkdown}): for an offer, the intro above the offer box
	 * @param ctaLabel button text (announcement with a {@code ctaPath})
	 */
	public record Copy(String subject, String body, String ctaLabel) {
	}

	public CampaignContent {
		copies = copies == null ? Map.of() : Map.copyOf(copies);
		ctaPath = ctaPath == null || ctaPath.isBlank() ? null : ctaPath.strip();
	}

	public Copy copyFor(String locale) {
		Copy copy = copies.get(locale);
		return copy == null || copy.subject() == null || copy.subject().isBlank() ? copies.get("vi") : copy;
	}

	/** Subject shown in lists (Vietnamese). */
	public String title(CampaignType type) {
		if (type == CampaignType.POST) {
			return post == null ? "" : post.copyFor("vi").title();
		}
		Copy vi = copies.get("vi");
		return vi == null || vi.subject() == null ? "" : vi.subject().strip();
	}

	/** Checks what a campaign of {@code type} needs before it may be scheduled or sent; drafts may be incomplete. */
	public void requireComplete(CampaignType type) {
		if (type == CampaignType.POST) {
			if (post == null) {
				throw new InvalidInputException("Chọn bài viết cần báo");
			}
			return;
		}
		Copy vi = copies.get("vi");
		if (vi == null || vi.subject() == null || vi.subject().isBlank()) {
			throw new InvalidInputException("Cần tiêu đề tiếng Việt");
		}
		if (type == CampaignType.ANNOUNCEMENT && (vi.body() == null || vi.body().isBlank())) {
			throw new InvalidInputException("Cần nội dung tiếng Việt");
		}
		if (type == CampaignType.ANNOUNCEMENT && ctaPath != null && (vi.ctaLabel() == null || vi.ctaLabel().isBlank())) {
			throw new InvalidInputException("Nút cần có chữ");
		}
	}

	/** Size and shape limits, checked on every save. */
	public void validate() {
		for (Map.Entry<String, Copy> e : copies.entrySet()) {
			if (!e.getKey().equals("vi") && !e.getKey().equals("en")) {
				throw new InvalidInputException("copies only take vi and en");
			}
			Copy c = e.getValue();
			if (c == null) {
				continue;
			}
			if (c.subject() != null && c.subject().length() > 150) {
				throw new InvalidInputException("subject is at most 150 characters");
			}
			if (c.body() != null && c.body().length() > 4000) {
				throw new InvalidInputException("body is at most 4000 characters");
			}
			if (c.ctaLabel() != null && c.ctaLabel().length() > 40) {
				throw new InvalidInputException("ctaLabel is at most 40 characters");
			}
		}
		if (ctaPath != null && (!PATH.matcher(ctaPath).matches() || ctaPath.contains("//") || ctaPath.contains(".."))) {
			throw new InvalidInputException("ctaPath must be a site path such as /interview/");
		}
	}

}
