package com.vinhnq.api.comment.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.user.domain.AppUser;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

abstract class CommentSupport extends IntegrationTestSupport {

	static String newPostTarget() {
		return "post:test-post-" + UUID.randomUUID().toString().substring(0, 8);
	}

	static String newQuestionTarget() {
		return "question:kb-test-" + UUID.randomUUID().toString().substring(0, 8);
	}

	static String json(String value) {
		return "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n") + "\"";
	}

	ResultActions comment(AppUser author, String target, Long parentId, String body) throws Exception {
		return mvc.perform(post("/api/comments").with(signedInAs(author))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"target\":" + json(target) + (parentId == null ? "" : ",\"parentId\":" + parentId)
					+ ",\"body\":" + json(body) + "}"));
	}

	/** Posts and moves the author's comments back in time so the next post is not rate limited. */
	long commentId(AppUser author, String target, Long parentId, String body) throws Exception {
		String response = comment(author, target, parentId, body).andReturn().getResponse().getContentAsString();
		jdbc.update("update comment set created_at = created_at - interval '1 minute' where author_id = ?",
				author.id());
		return ((Number) JsonPath.read(response, "$.id")).longValue();
	}

	ResultActions report(AppUser reporter, long id, String reason) throws Exception {
		return mvc.perform(post("/api/comments/" + id + "/reports").with(signedInAs(reporter))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"reason\":\"" + reason + "\"}"));
	}

	ResultActions thread(AppUser viewer, String target) throws Exception {
		MockHttpServletRequestBuilder request = get("/api/comments").param("target", target);
		return mvc.perform(viewer == null ? request : request.with(signedInAs(viewer)));
	}

}
