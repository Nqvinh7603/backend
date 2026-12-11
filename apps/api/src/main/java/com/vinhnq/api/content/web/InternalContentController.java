package com.vinhnq.api.content.web;

import com.vinhnq.api.content.application.ContentStatusService;
import com.vinhnq.api.content.domain.Access;
import com.vinhnq.api.content.domain.CatalogItem;
import com.vinhnq.api.content.domain.ContentKey;
import com.vinhnq.api.content.domain.ContentType;
import com.vinhnq.api.content.domain.StatusSnapshot;
import com.vinhnq.api.content.domain.Visibility;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

/**
 * Service-to-service endpoints for the web app (X-Content-Token, see InternalAccess). Each web instance polls
 * {@code GET /status} every few seconds with If-None-Match, so an unchanged map costs a 304 and two tiny queries.
 */
@RestController
@Tag(name = "Internal: content", description = "Status map and catalog sync for the web app")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class InternalContentController {

	static final String CATALOG_PATH = "/api/internal/content/catalog";

	private final ContentStatusService content;

	@GetMapping("/api/internal/content/status")
	ResponseEntity<SnapshotResponse> status(@RequestHeader(value = "If-None-Match", required = false) String etag) {
		StatusSnapshot snapshot = content.snapshot();
		String tag = "\"" + snapshot.version() + ":" + (snapshot.catalogHash() == null ? "" : snapshot.catalogHash()) + "\"";
		if (tag.equals(etag)) {
			return ResponseEntity.status(304).eTag(tag).build();
		}
		return ResponseEntity.ok()
			.eTag(tag)
			.cacheControl(CacheControl.noStore())
			.body(new SnapshotResponse(snapshot.version(), snapshot.catalogHash(),
					snapshot.items().stream()
						.map(o -> new ItemResponse(o.type().key(), o.slug(), o.lang(),
								o.status() == null ? null : o.status().key(), o.featured(), o.publishAt(),
								o.access() == null ? null : o.access().key()))
						.toList()));
	}

	/** 204 either way; the body says whether the stored catalog changed. */
	@PutMapping(CATALOG_PATH)
	SyncResponse catalog(@Valid @RequestBody CatalogRequest body) {
		List<CatalogItem> items = body.items().stream().map(CatalogEntry::toDomain).toList();
		return new SyncResponse(content.syncCatalog(body.hash(), items));
	}

	record SnapshotResponse(String version, String catalogHash, List<ItemResponse> items) {
	}

	record ItemResponse(String type, String slug, String lang, String status, Boolean featured, Instant publishAt,
			String access) {
	}

	record CatalogRequest(@NotBlank @Size(max = 64) String hash,
			@NotNull @Size(max = ContentStatusService.MAX_CATALOG_ITEMS) List<@Valid CatalogEntry> items) {
	}

	record CatalogEntry(@NotBlank String type, @NotBlank @Size(max = 200) String slug, @Size(max = 300) String titleVi,
			@Size(max = 300) String titleEn, @Size(max = 64) String group, @Size(max = 200) String groupLabel,
			Instant date, String status, boolean featured, Instant publishAt, String access,
			@Size(max = 8) String level, Integer quiz, Integer order) {

		CatalogItem toDomain() {
			return new CatalogItem(new ContentKey(ContentType.fromKey(type), slug), titleVi, titleEn, group, groupLabel,
					date, status == null || status.isBlank() ? null : Visibility.fromKey(status), featured, publishAt,
					access == null || access.isBlank() ? null : Access.fromKey(access), level, quiz, order);
		}

	}

	record SyncResponse(boolean changed) {
	}

}
