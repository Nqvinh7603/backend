package com.vinhnq.api.content.domain;

import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Public URLs Cloudflare may hold for guests that show an item: the item's own pages (vi at the root, en under /en)
 * and the lists built from it. Gated pages (interview, roadmap…) are never cached at the edge (private, no-store), so
 * a question only touches the public search index and the sitemap. Keep in step with apps/web (routes, sitemap
 * file names {@code <source>-<locale>-<n>.xml}, library page size).
 */
public final class PurgeUrls {

	/** Library pagination (apps/web features/library/filters.ts PAGE_SIZE). */
	public static final int LIBRARY_PAGE_SIZE = 24;

	private static final List<String> LOCALES = List.of("", "/en");

	private PurgeUrls() {
	}

	/** @param libraryPages pages of the post library ({@code ?page=2..n} are cached as separate URLs) */
	public static List<String> forItems(String baseUrl, Collection<ContentKey> keys, int libraryPages) {
		Set<String> urls = new LinkedHashSet<>();
		boolean anyPost = false;
		boolean anyQuestion = false;
		for (ContentKey key : keys) {
			if (key.type() == ContentType.POST) {
				anyPost = true;
				for (String locale : LOCALES) {
					urls.add(locale + "/posts/" + key.slug() + "/");
				}
			}
			else {
				anyQuestion = true;
			}
		}
		if (anyPost) {
			for (String locale : LOCALES) {
				urls.add(locale + "/");
				urls.add(locale + "/posts/");
				for (int page = 2; page <= libraryPages; page++) {
					urls.add(locale + "/posts/?page=" + page);
				}
				urls.add(locale + "/vocab/");
				urls.add(locale + "/vocab/phrases/");
				urls.add(locale + "/vocab/data/");
			}
			for (String source : List.of("posts", "pages", "vocab")) {
				urls.add("/sitemaps/" + source + "-vi-1.xml");
				urls.add("/sitemaps/" + source + "-en-1.xml");
			}
		}
		if (anyQuestion) {
			for (String locale : LOCALES) {
				urls.add(locale + "/search/questions/");
			}
			urls.add("/sitemaps/interview-vi-1.xml");
			urls.add("/sitemaps/interview-en-1.xml");
		}
		if (!urls.isEmpty()) {
			urls.add("/sitemap.xml");
		}
		return urls.stream().map(path -> baseUrl + path).toList();
	}

	public static int libraryPages(long posts) {
		return (int) Math.max(1, (posts + LIBRARY_PAGE_SIZE - 1) / LIBRARY_PAGE_SIZE);
	}

}
