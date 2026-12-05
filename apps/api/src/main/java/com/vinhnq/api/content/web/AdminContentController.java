package com.vinhnq.api.content.web;

import com.vinhnq.api.content.application.ContentStatusService;
import com.vinhnq.api.content.domain.Access;
import com.vinhnq.api.content.domain.ContentCursor;
import com.vinhnq.api.content.domain.ContentKey;
import com.vinhnq.api.content.domain.ContentPage;
import com.vinhnq.api.content.domain.ContentQuery;
import com.vinhnq.api.content.domain.ContentRow;
import com.vinhnq.api.content.domain.ContentRules;
import com.vinhnq.api.content.domain.ContentSort;
import com.vinhnq.api.content.domain.ContentType;
import com.vinhnq.api.content.domain.Field;
import com.vinhnq.api.content.domain.GroupFacet;
import com.vinhnq.api.content.domain.StatusChange;
import com.vinhnq.api.content.domain.StatusOverride;
import com.vinhnq.api.content.domain.Visibility;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * "Nội dung" tab of the admin console: the Markdown catalog with its status overrides, keyset-paged and filtered in
 * SQL, and bulk changes. Every change is audited and bumps the revision the web instances watch.
 */
@RestController
@RequestMapping("/api/admin/content")
@PreAuthorize("hasAuthority('PERM_content.manage')")
@Tag(name = "Admin: content", description = "Publish, hide, feature or schedule posts and questions")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AdminContentController {

	private final ContentStatusService content;

	private final CurrentUser currentUser;

	/**
	 * Follow {@code next} for the following page (keyset), or pass {@code offset} to jump to a numbered page;
	 * {@code total} counts every match.
	 */
	@GetMapping
	PageResponse page(@AuthenticationPrincipal SessionUser principal, @RequestParam(required = false) String query,
			@RequestParam(required = false) String type, @RequestParam(required = false) String group,
			@RequestParam(required = false) String status, @RequestParam(required = false) String lang,
			@RequestParam(required = false) String sort, @RequestParam(required = false) String cursor,
			@RequestParam(defaultValue = "50") int size, @RequestParam(required = false) String access,
			@RequestParam(defaultValue = "0") int offset) {
		ContentQuery q = new ContentQuery(query, type == null || type.isBlank() ? null : ContentType.fromKey(type), group,
				status, lang, ContentSort.fromKey(sort), ContentCursor.decode(cursor), size,
				access == null || access.isBlank() ? null : Access.fromKey(access), offset);
		ContentPage page = content.page(currentUser.actor(principal), q);
		return new PageResponse(page.items().stream().map(RowResponse::from).toList(),
				page.next() == null ? null : page.next().encode(), page.total());
	}

	@GetMapping("/groups")
	List<GroupResponse> groups(@AuthenticationPrincipal SessionUser principal) {
		return content.groups(currentUser.actor(principal)).stream().map(GroupResponse::from).toList();
	}

	/** Overrides of one item (the preview banner on a hidden page asks this). */
	@GetMapping("/item")
	RowResponse item(@AuthenticationPrincipal SessionUser principal, @RequestParam String type, @RequestParam String slug) {
		return RowResponse.from(content.item(currentUser.actor(principal), new ContentKey(ContentType.fromKey(type), slug)));
	}

	@PutMapping("/status")
	ChangedResponse change(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody ChangeRequest body) {
		return new ChangedResponse(content.apply(currentUser.actor(principal), body.toDomain()));
	}

	@PostMapping("/status/reset")
	ChangedResponse reset(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody ResetRequest body) {
		return new ChangedResponse(content.reset(currentUser.actor(principal), keys(body.items()), body.lang()));
	}

	record ItemRef(@NotBlank String type, @NotBlank @Size(max = 200) String slug) {

		ContentKey toKey() {
			return new ContentKey(ContentType.fromKey(type), slug);
		}

	}

	/**
	 * Fields left out are kept. {@code status}: published | hidden | members | inherit; {@code featured}: true | false |
	 * "inherit"; {@code publishAt}: ISO-8601 instant, or "inherit" / "" to drop the schedule; {@code access}
	 * (questions only): free | pro | inherit.
	 */
	record ChangeRequest(@NotNull @Size(min = 1, max = StatusChange.MAX_ITEMS) List<@Valid ItemRef> items, String lang,
			String status, Object featured, String publishAt, String access) {

		StatusChange toDomain() {
			return new StatusChange(keys(items), lang, statusField(), featuredField(), publishField(), accessField());
		}

		private Field<Access> accessField() {
			if (access == null) {
				return Field.keep();
			}
			return "inherit".equals(access) ? Field.inherit() : Field.set(Access.fromKey(access));
		}

		private Field<Visibility> statusField() {
			if (status == null) {
				return Field.keep();
			}
			return "inherit".equals(status) ? Field.inherit() : Field.set(Visibility.fromKey(status));
		}

		private Field<Boolean> featuredField() {
			if (featured == null) {
				return Field.keep();
			}
			if (featured instanceof Boolean b) {
				return Field.set(b);
			}
			if ("inherit".equals(featured)) {
				return Field.inherit();
			}
			throw new InvalidInputException("featured must be true, false or \"inherit\"");
		}

		private Field<Instant> publishField() {
			if (publishAt == null) {
				return Field.keep();
			}
			if (publishAt.isBlank() || "inherit".equals(publishAt)) {
				return Field.inherit();
			}
			try {
				return Field.set(Instant.parse(publishAt));
			}
			catch (DateTimeParseException e) {
				throw new InvalidInputException("publishAt must be an ISO-8601 instant");
			}
		}

	}

	/** {@code lang}: *, vi, en, or omitted / "all" for every language. */
	record ResetRequest(@NotNull @Size(min = 1, max = StatusChange.MAX_ITEMS) List<@Valid ItemRef> items, String lang) {
	}

	private static List<ContentKey> keys(List<ItemRef> items) {
		return items.stream().map(ItemRef::toKey).toList();
	}

	record ChangedResponse(int changed) {
	}

	record PageResponse(List<RowResponse> items, String next, long total) {
	}

	record GroupResponse(String type, String key, String label, long count) {

		static GroupResponse from(GroupFacet g) {
			return new GroupResponse(g.type().key(), g.key(), g.label(), g.count());
		}

	}

	record OverrideResponse(String lang, String status, Boolean featured, Instant publishAt, String access,
			Instant updatedAt, String updatedBy) {

		static OverrideResponse from(StatusOverride o) {
			return o == null ? null
					: new OverrideResponse(o.lang(), o.status() == null ? null : o.status().key(), o.featured(),
							o.publishAt(), o.access() == null ? null : o.access().key(), o.updatedAt(),
							o.updatedByEmail());
		}

	}

	record Frontmatter(String status, boolean featured, Instant publishAt, String access) {
	}

	/**
	 * {@code fmAccess}, {@code access} (shared override) and {@code effectiveAccess} are null for posts; a question
	 * with no value anywhere is effectively pro.
	 */
	record RowResponse(String type, String slug, String titleVi, String titleEn, String group, String groupLabel,
			Instant date, Frontmatter frontmatter, OverrideResponse shared, Map<String, OverrideResponse> languages,
			String fmAccess, String access, String effectiveAccess) {

		static RowResponse from(ContentRow row) {
			var item = row.item();
			boolean question = item.key().type() == ContentType.QUESTION;
			Access override = row.shared() == null ? null : row.shared().access();
			return new RowResponse(item.key().type().key(), item.key().slug(), item.titleVi(), item.titleEn(), item.group(),
					item.groupLabel(), item.date(),
					new Frontmatter(item.fmStatus() == null ? null : item.fmStatus().key(), item.fmFeatured(),
							item.fmPublishAt(), item.fmAccess() == null ? null : item.fmAccess().key()),
					OverrideResponse.from(row.shared()), row.languages()
						.entrySet()
						.stream()
						.collect(Collectors.toMap(Map.Entry::getKey, e -> OverrideResponse.from(e.getValue()))),
					item.fmAccess() == null ? null : item.fmAccess().key(), override == null ? null : override.key(),
					question ? ContentRules.effectiveAccess(override, item.fmAccess()).key() : null);
		}

	}

}
