package com.vinhnq.api.comment.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

class CommentModerationTest extends CommentSupport {

	private AppUser author;

	private AppUser editor;

	private String target;

	@BeforeEach
	void setUp() {
		author = existingUser();
		editor = existingUser(SystemRole.EDITOR);
		target = newPostTarget();
	}

	private long hiddenComment() throws Exception {
		long id = commentId(author, target, null, "rude words");
		for (int i = 0; i < 3; i++) {
			report(existingUser(), id, "ABUSE").andExpect(status().isOk());
		}
		return id;
	}

	@Test
	void givenReportedAndPlainComments_whenListingAll_thenReportedPinnedThenNewestFirstAcrossPages() throws Exception {
		long plain = commentId(author, target, null, "plain words");
		long reported = commentId(author, target, null, "rude words");
		report(existingUser(), reported, "SPAM").andExpect(status().isOk());
		long newer = commentId(author, target, null, "newer words");

		List<Map<String, Object>> rows = new ArrayList<>();
		String cursor = null;
		int pages = 0;
		do {
			String body = mvc.perform(get("/api/admin/comments").param("filter", "ALL")
				.param("cursor", cursor == null ? "" : cursor)
				.with(signedInAs(editor))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
			rows.addAll(JsonPath.read(body, "$.items"));
			cursor = JsonPath.read(body, "$.nextCursor");
			pages++;
		}
		while (cursor != null && pages < 500);

		List<Long> ids = rows.stream().map(row -> ((Number) row.get("id")).longValue()).toList();
		assertThat(ids).doesNotHaveDuplicates().contains(plain, reported, newer);
		assertThat(ids.indexOf(reported)).isLessThan(ids.indexOf(newer));
		assertThat(ids.indexOf(newer)).isLessThan(ids.indexOf(plain));
		// Every reported row comes before every other row; inside each group the newest (highest id) first.
		List<Boolean> pinned = rows.stream().map(row -> ((Number) row.get("reportCount")).intValue() > 0).toList();
		assertThat(pinned.indexOf(false) == -1 || !pinned.subList(pinned.indexOf(false), pinned.size()).contains(true))
			.isTrue();
		assertThat(rows.stream().map(row -> (String) row.get("status"))).doesNotContain("DELETED");
		mvc.perform(get("/api/admin/comments").param("filter", "ALL").param("cursor", "5").with(signedInAs(editor)))
			.andExpect(status().isBadRequest());
		mvc.perform(get("/api/admin/comments").param("filter", "REPORTED").param("cursor", "1:5")
			.with(signedInAs(editor))).andExpect(status().isBadRequest());
		mvc.perform(get("/api/admin/comments").param("filter", "ALL").with(signedInAs(existingUser())))
			.andExpect(status().isForbidden());
	}

	@Test
	void givenMember_whenOpeningModeration_then403() throws Exception {
		mvc.perform(get("/api/admin/comments").with(signedInAs(existingUser()))).andExpect(status().isForbidden());
		mvc.perform(get("/api/admin/comment-bans").with(signedInAs(existingUser())))
			.andExpect(status().isForbidden());
	}

	@Test
	void givenHiddenComment_whenEditorListsAndRestores_thenVisibleAgainAndAudited() throws Exception {
		long id = hiddenComment();

		mvc.perform(get("/api/admin/comments").param("filter", "HIDDEN").with(signedInAs(editor)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.items[?(@.id == " + id + ")].reportCount").value(hasItem(3)))
			.andExpect(jsonPath("$.items[?(@.id == " + id + ")].author.email").value(hasItem(author.email())));
		mvc.perform(post("/api/admin/comments/" + id + "/restore").with(signedInAs(editor)).with(xsrf()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("VISIBLE"));

		thread(null, target).andExpect(jsonPath("$.count").value(1))
			.andExpect(jsonPath("$.items[0].comment.body").value("rude words"));
		mvc.perform(get("/api/admin/comments").param("filter", "REPORTED").with(signedInAs(editor)))
			.andExpect(jsonPath("$.items[*].id").value(not(hasItem((int) id))));
		assertThat(auditRows("comment.restore", "comment:" + id)).isEqualTo(1);
	}

	@Test
	void givenHiddenComment_whenEditorDeletes_thenGoneAndCountUnchanged() throws Exception {
		long id = hiddenComment();

		mvc.perform(delete("/api/admin/comments/" + id).with(signedInAs(editor)).with(xsrf()))
			.andExpect(status().isNoContent());

		thread(null, target).andExpect(jsonPath("$.count").value(0));
		assertThat(jdbc.queryForObject("select status from comment where id = ?", String.class, id))
			.isEqualTo("DELETED");
		assertThat(auditRows("comment.delete", "comment:" + id)).isEqualTo(1);
	}

	@Test
	void givenEditor_whenBanningMember_thenMemberCannotCommentUntilUnbanned() throws Exception {
		ban(editor, author.id()).andExpect(status().isNoContent());

		comment(author, target, null, "still here?").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("comment_banned"));
		mvc.perform(get("/api/admin/comment-bans").with(signedInAs(editor)))
			.andExpect(jsonPath("$.items[*].userId").value(hasItem((int) author.id())));
		assertThat(auditRows("comment.ban", "user:" + author.id())).isEqualTo(1);

		mvc.perform(delete("/api/admin/comment-bans/" + author.id()).with(signedInAs(editor)).with(xsrf()))
			.andExpect(status().isNoContent());
		comment(author, target, null, "back").andExpect(status().isCreated());
	}

	@Test
	void givenEditor_whenBanningAnAdminOrThemselves_then403ByRank() throws Exception {
		AppUser admin = existingUser(SystemRole.ADMIN);

		ban(editor, admin.id()).andExpect(status().isForbidden());
		ban(editor, editor.id()).andExpect(status().isForbidden());
		ban(admin, editor.id()).andExpect(status().isNoContent());
	}

	@Test
	void givenAdminComment_whenEditorDeletesIt_then403ByRank() throws Exception {
		AppUser admin = existingUser(SystemRole.ADMIN);
		long id = commentId(admin, target, null, "admin says");

		mvc.perform(delete("/api/admin/comments/" + id).with(signedInAs(editor)).with(xsrf()))
			.andExpect(status().isForbidden());
	}

	@Test
	void givenCustomRoleWithoutPermission_whenModerating_then403() throws Exception {
		AppUser member = existingUser(SystemRole.MEMBER);
		long id = hiddenComment();

		mvc.perform(post("/api/admin/comments/" + id + "/restore").with(signedInAs(member)).with(xsrf()))
			.andExpect(status().isForbidden());
	}

	private ResultActions ban(AppUser actor, long userId) throws Exception {
		return mvc.perform(put("/api/admin/comment-bans/" + userId).with(signedInAs(actor))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"reason\":\"spam\"}"));
	}

}
