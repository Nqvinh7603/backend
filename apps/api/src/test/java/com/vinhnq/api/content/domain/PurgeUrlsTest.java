package com.vinhnq.api.content.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

class PurgeUrlsTest {

	private static final String BASE = "https://steelreed.com";

	@Test
	void givenAPost_thenBothLanguagesListsLibraryPagesVocabAndSitemaps() {
		List<String> urls = PurgeUrls.forItems(BASE, List.of(new ContentKey(ContentType.POST, "git")), PurgeUrls.libraryPages(169));
		assertThat(urls).contains(BASE + "/posts/git/", BASE + "/en/posts/git/", BASE + "/", BASE + "/en/", BASE + "/posts/",
				BASE + "/en/posts/?page=8", BASE + "/vocab/data/", BASE + "/sitemap.xml", BASE + "/sitemaps/posts-en-1.xml")
			.doesNotContain(BASE + "/posts/?page=9", BASE + "/search/questions/")
			.doesNotHaveDuplicates();
	}

	@Test
	void givenOnlyAQuestion_thenOnlyThePublicSearchIndexAndSitemap() {
		List<String> urls = PurgeUrls.forItems(BASE, List.of(new ContentKey(ContentType.QUESTION, "gc-roots")), 1);
		assertThat(urls).containsExactlyInAnyOrder(BASE + "/search/questions/", BASE + "/en/search/questions/",
				BASE + "/sitemaps/interview-vi-1.xml", BASE + "/sitemaps/interview-en-1.xml", BASE + "/sitemap.xml");
	}

	@Test
	void givenManyPosts_thenListsAppearOnce() {
		List<ContentKey> keys = List.of(new ContentKey(ContentType.POST, "a"), new ContentKey(ContentType.POST, "b"));
		assertThat(PurgeUrls.forItems(BASE, keys, 1).stream().filter((BASE + "/")::equals)).hasSize(1);
		assertThat(PurgeUrls.forItems(BASE, List.of(), 1)).isEmpty();
	}

}
