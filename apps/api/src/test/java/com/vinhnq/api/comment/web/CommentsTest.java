package com.vinhnq.api.comment.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.user.domain.AppUser;
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

class CommentsTest extends CommentSupport {

	@Autowired
	EntityManagerFactory emf;

	private AppUser alice;

	private AppUser bob;

	private String target;

	@BeforeEach
	void setUp() {
		alice = existingUser();
		bob = existingUser();
		target = newPostTarget();
	}

	@Test
	void givenMember_whenCommenting_thenPublishedImmediatelyAndCounted() throws Exception {
		comment(alice, target, null, "Great post, **thanks**").andExpect(status().isCreated())
			.andExpect(jsonPath("$.status").value("VISIBLE"))
			.andExpect(jsonPath("$.mine").value(true))
			.andExpect(jsonPath("$.canEdit").value(true))
			.andExpect(jsonPath("$.author.name").value("Test"));

		thread(null, target).andExpect(status().isOk())
			.andExpect(jsonPath("$.count").value(1))
			.andExpect(jsonPath("$.items", hasSize(1)))
			.andExpect(jsonPath("$.items[0].comment.body").value("Great post, **thanks**"))
			.andExpect(jsonPath("$.items[0].comment.mine").value(false))
			.andExpect(jsonPath("$.nextCursor").value(nullValue()))
			.andExpect(header().string("Cache-Control", containsString("public")))
			.andExpect(header().exists("ETag"));
		mvc.perform(get("/api/comments/count").param("target", target))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.count").value(1));
	}

	@Test
	void givenGuest_whenReadingCacheablePublicEndpoints_thenNoCookieIsSetSoACdnCanCacheThem() throws Exception {
		for (String path : new String[] { "/api/comments?target=" + target, "/api/comments/count?target=" + target,
				"/api/leaderboard", "/api/profiles/nobody-here" }) {
			mvc.perform(get(path)).andExpect(header().doesNotExist("Set-Cookie"));
		}
		mvc.perform(get("/api/questions").param("postSlug", "x")).andExpect(header().exists("Set-Cookie"));
		mvc.perform(get("/api/comments").param("target", target).cookie(new jakarta.servlet.http.Cookie("SESSION", "x")))
			.andExpect(header().exists("Set-Cookie"));
	}

	@Test
	void givenWriteWithoutCsrfToken_whenPosting_then403() throws Exception {
		mvc.perform(post("/api/comments").with(signedInAs(alice))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"target\":\"" + target + "\",\"body\":\"hi\"}")).andExpect(status().isForbidden());
	}

	@Test
	void givenSignedInReader_whenReadingThread_thenResponseIsPrivate() throws Exception {
		thread(bob, target).andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", containsString("no-store")));
	}

	@Test
	void givenGuest_whenCommenting_then401() throws Exception {
		mvc.perform(post("/api/comments").with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"target\":\"" + target + "\",\"body\":\"hi\"}")).andExpect(status().isUnauthorized());
	}

	@Test
	void givenQuestionThread_whenGuestReads_then401AndMemberReads200() throws Exception {
		String question = newQuestionTarget();
		commentId(alice, question, null, "Is the deep dive wrong about G1?");

		thread(null, question).andExpect(status().isUnauthorized())
			.andExpect(jsonPath("$.error").value("unauthenticated"));
		mvc.perform(get("/api/comments/count").param("target", question)).andExpect(status().isUnauthorized());
		thread(bob, question).andExpect(status().isOk()).andExpect(jsonPath("$.count").value(1));
	}

	@Test
	void givenInvalidTargets_whenReading_then400() throws Exception {
		for (String bad : new String[] { "post", "page:x", "post:UPPER", "question:not-kb", "post:../etc" }) {
			thread(null, bad).andExpect(status().isBadRequest());
		}
	}

	@Test
	void givenACommentJustPosted_whenPostingAgainWithin20s_then429WithRetryAfter() throws Exception {
		comment(alice, target, null, "first").andExpect(status().isCreated());

		comment(alice, target, null, "second").andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.error").value("rate_limited"))
			.andExpect(header().exists("Retry-After"));
	}

	@Test
	void givenTenCommentsInTheLastHour_whenPostingEleventh_then429() throws Exception {
		for (int i = 0; i < 10; i++) {
			commentId(alice, target, null, "comment " + i);
		}

		comment(alice, target, null, "eleventh").andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.detail").value(containsString("per hour")));
		jdbc.update("update comment set created_at = now() - interval '61 minutes' where author_id = ?", alice.id());
		comment(alice, target, null, "after an hour").andExpect(status().isCreated());
	}

	@Test
	void givenSpamOrTooLong_whenCommenting_then400WithStableCodes() throws Exception {
		comment(alice, target, null, "see https://a.example and https://b.example and www.c.example.com")
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.error").value("too_many_links"));
		comment(alice, target, null, "Join t.me/cheapsignals now").andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.error").value("spam"));
		comment(alice, target, null, "x".repeat(2001)).andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.error").value("comment_too_long"));
		comment(alice, target, null, "   \n  ").andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.error").value("empty_comment"));
		comment(alice, target, null, "two links ok: https://a.example https://b.example").andExpect(status().isCreated());
	}

	@Test
	void givenOwnComment_whenEditingWithin15Minutes_thenOkAndAfterwards409() throws Exception {
		long id = commentId(alice, target, null, "typo");

		edit(alice, id, "fixed").andExpect(status().isOk())
			.andExpect(jsonPath("$.body").value("fixed"))
			.andExpect(jsonPath("$.editedAt").isNotEmpty());
		edit(bob, id, "hijack").andExpect(status().isForbidden());
		jdbc.update("update comment set created_at = now() - interval '16 minutes' where id = ?", id);
		edit(alice, id, "too late").andExpect(status().isConflict())
			.andExpect(jsonPath("$.error").value("edit_window_closed"));
	}

	@Test
	void givenOwnCommentWithReplies_whenDeleting_thenPlaceholderKeepsRepliesAndCountDrops() throws Exception {
		long parent = commentId(alice, target, null, "parent");
		commentId(bob, target, parent, "reply");

		mvc.perform(delete("/api/comments/" + parent).with(signedInAs(bob)).with(xsrf()))
			.andExpect(status().isForbidden());
		mvc.perform(delete("/api/comments/" + parent).with(signedInAs(alice)).with(xsrf()))
			.andExpect(status().isNoContent());

		thread(null, target).andExpect(jsonPath("$.count").value(1))
			.andExpect(jsonPath("$.items", hasSize(1)))
			.andExpect(jsonPath("$.items[0].comment.status").value("DELETED"))
			.andExpect(jsonPath("$.items[0].comment.body").value(nullValue()))
			.andExpect(jsonPath("$.items[0].comment.author").value(nullValue()))
			.andExpect(jsonPath("$.items[0].replies[0].body").value("reply"));
	}

	@Test
	void givenAReply_whenReplyingToIt_then400OneLevelOnly() throws Exception {
		long parent = commentId(alice, target, null, "parent");
		long reply = commentId(bob, target, parent, "reply");

		comment(alice, target, reply, "nested").andExpect(status().isBadRequest());
		comment(alice, newPostTarget(), parent, "other thread").andExpect(status().isBadRequest());
	}

	@Test
	void givenThreeDistinctReports_whenThresholdReached_thenHiddenForOthersButShownToAuthor() throws Exception {
		long id = commentId(alice, target, null, "controversial");
		AppUser carol = existingUser();
		AppUser dave = existingUser();

		report(alice, id, "SPAM").andExpect(status().isForbidden());
		report(bob, id, "SPAM").andExpect(status().isOk()).andExpect(jsonPath("$.hidden").value(false));
		report(bob, id, "ABUSE").andExpect(status().isOk()).andExpect(jsonPath("$.hidden").value(false));
		report(carol, id, "OFF_TOPIC").andExpect(status().isOk()).andExpect(jsonPath("$.hidden").value(false));
		thread(bob, target).andExpect(jsonPath("$.items[0].comment.reported").value(true));
		report(dave, id, "SPAM").andExpect(status().isOk()).andExpect(jsonPath("$.hidden").value(true));

		thread(null, target).andExpect(jsonPath("$.count").value(0)).andExpect(jsonPath("$.items", hasSize(0)));
		thread(alice, target).andExpect(jsonPath("$.items", hasSize(1)))
			.andExpect(jsonPath("$.items[0].comment.status").value("HIDDEN"))
			.andExpect(jsonPath("$.items[0].comment.body").value("controversial"));
		assertThat(jdbc.queryForObject("select report_count from comment where id = ?", Integer.class, id))
			.isEqualTo(3);
	}

	@Test
	void givenTwentyFiveComments_whenPaging_thenTwentyNewestFirstThenFive() throws Exception {
		for (int i = 0; i < 25; i++) {
			commentId(i % 2 == 0 ? alice : bob, target, null, "c" + i);
			if (i % 2 == 1) {
				jdbc.update("update comment set created_at = created_at - interval '1 hour' where author_id in (?, ?)",
						alice.id(), bob.id());
			}
		}

		String first = thread(null, target).andExpect(jsonPath("$.items", hasSize(20)))
			.andExpect(jsonPath("$.items[0].comment.body").value("c24"))
			.andExpect(jsonPath("$.count").value(25))
			.andReturn()
			.getResponse()
			.getContentAsString();
		String cursor = JsonPath.read(first, "$.nextCursor");
		mvc.perform(get("/api/comments").param("target", target).param("cursor", cursor))
			.andExpect(jsonPath("$.items", hasSize(5)))
			.andExpect(jsonPath("$.items[0].comment.body").value("c4"))
			.andExpect(jsonPath("$.nextCursor").value(nullValue()));
	}

	@Test
	void givenManyReplies_whenReadingThread_thenPreviewThenRepliesEndpointPages() throws Exception {
		long parent = commentId(alice, target, null, "parent");
		for (int i = 0; i < 5; i++) {
			commentId(bob, target, parent, "r" + i);
			jdbc.update("update comment set created_at = created_at - interval '1 hour' where author_id = ?",
					bob.id());
		}

		thread(null, target).andExpect(jsonPath("$.items[0].replies", hasSize(3)))
			.andExpect(jsonPath("$.items[0].replyCount").value(5))
			.andExpect(jsonPath("$.items[0].replies[0].body").value("r0"));
		mvc.perform(get("/api/comments/" + parent + "/replies"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.items", hasSize(5)))
			.andExpect(jsonPath("$.items[4].body").value("r4"));
	}

	@Test
	void givenBannedUser_whenCommenting_then403CommentBanned() throws Exception {
		jdbc.update("insert into comment_ban (user_id) values (?)", alice.id());

		comment(alice, target, null, "hello").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("comment_banned"));
		thread(alice, target).andExpect(jsonPath("$.viewerBanned").value(true));
	}

	/** No N+1: a thread page costs the same number of statements with 2 or 20 comments (each with replies). */
	@Test
	void givenThreadsOfDifferentSizes_whenReading_thenStatementCountIsConstant() throws Exception {
		String small = newPostTarget();
		String large = newPostTarget();
		seed(small, 2);
		seed(large, 20);
		Statistics stats = emf.unwrap(SessionFactory.class).getStatistics();
		stats.setStatisticsEnabled(true);

		stats.clear();
		thread(bob, small).andExpect(status().isOk()).andExpect(jsonPath("$.items", hasSize(2)));
		long smallStatements = stats.getPrepareStatementCount();
		stats.clear();
		thread(bob, large).andExpect(status().isOk()).andExpect(jsonPath("$.items", hasSize(20)));
		long largeStatements = stats.getPrepareStatementCount();

		assertThat(largeStatements).isEqualTo(smallStatements);
		assertThat(largeStatements).isLessThanOrEqualTo(12);
	}

	private void seed(String thread, int parents) {
		for (int i = 0; i < parents; i++) {
			Long parent = jdbc.queryForObject(
					"insert into comment (target_type, target_key, author_id, body, created_at) values ('POST', ?, ?, ?, now() - interval '2 hours') returning id",
					Long.class, thread.substring(5), alice.id(), "p" + i);
			for (int r = 0; r < 4; r++) {
				jdbc.update(
						"insert into comment (target_type, target_key, parent_id, author_id, body, created_at) values ('POST', ?, ?, ?, ?, now() - interval '2 hours')",
						thread.substring(5), parent, bob.id(), "r" + r);
			}
		}
	}

	private org.springframework.test.web.servlet.ResultActions edit(AppUser user, long id, String body)
			throws Exception {
		return mvc.perform(patch("/api/comments/" + id).with(signedInAs(user))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"body\":" + json(body) + "}"));
	}

}
