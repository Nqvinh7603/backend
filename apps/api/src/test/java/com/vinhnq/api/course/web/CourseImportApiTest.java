package com.vinhnq.api.course.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.util.Arrays;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;

/** Uploading chapters and zips: content managers only, bigger than the usual body limit, nothing of the text logged. */
class CourseImportApiTest extends IntegrationTestSupport {

	private static final String CHAPTERS = "/api/admin/courses/chapters";

	private static final String FILES = "/api/admin/courses/files?course=ewallet&chapter=2&kind=starter&name=";

	private static final String SVG = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'><path d='M0 0'/></svg>";

	@AfterEach
	void noChapters() {
		jdbc.update("delete from course_chapter where course = 'ewallet'");
	}

	private ResultActions chapter(AppUser user, int number, boolean free, String body, String svg) throws Exception {
		return mvc.perform(put(CHAPTERS).with(signedInAs(user)).with(xsrf()).contentType("application/json").content("""
				{"course":"ewallet","number":%d,"title":"Placeholder","summary":"","duration":"2 giờ","free":%s,
				 "published":true,"body":"%s","diagrams":{"0123456789abcdef":"%s"}}
				""".formatted(number, free, body, svg)));
	}

	private ResultActions zip(AppUser user, String name, byte[] bytes) throws Exception {
		return mvc
			.perform(put(FILES + name).with(signedInAs(user)).with(xsrf()).contentType("application/zip").content(bytes));
	}

	private static byte[] zipOf(int size) {
		byte[] bytes = new byte[size];
		System.arraycopy(new byte[] { 'P', 'K', 3, 4 }, 0, bytes, 0, 4);
		return bytes;
	}

	@Test
	void givenContentManager_whenUploadsAChapterAndItsZip_thenBothAreStored_andTheAuditHasNoText() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		String body = "placeholder-body ".repeat(6000); // about 100 KB, over the 64 KB default limit
		chapter(owner, 2, false, body, SVG).andExpect(status().isNoContent());
		zip(owner, "wallet-ch02-start.zip", zipOf(200_000)).andExpect(status().isOk())
			.andExpect(jsonPath("$.size").value(200_000))
			.andExpect(jsonPath("$.sha256").isNotEmpty());
		// Again, with a new text: replaced, and the zip stays.
		chapter(owner, 2, false, "placeholder-second", SVG).andExpect(status().isNoContent());

		mvc.perform(get(CHAPTERS + "?course=ewallet").with(signedInAs(owner)))
			.andExpect(jsonPath("$.length()").value(1))
			.andExpect(jsonPath("$[0].files[0].name").value("wallet-ch02-start.zip"))
			.andExpect(content().string(not(containsString("placeholder-second"))));
		mvc.perform(get("/api/courses/ewallet/chapters/2").with(signedInAs(owner)))
			.andExpect(jsonPath("$.body").value("placeholder-second"))
			.andExpect(jsonPath("$.diagrams['0123456789abcdef']").value(SVG));
		assertThat(jdbc.queryForList("select detail::text from audit_log where action like 'course.%' and actor_id = ?",
				String.class, owner.id()))
			.hasSize(3)
			.noneMatch(d -> d.contains("placeholder"));
	}

	@Test
	void givenMemberOrGuest_thenRefused() throws Exception {
		AppUser member = existingUser();
		chapter(member, 2, false, "x", SVG).andExpect(status().isForbidden());
		zip(member, "a.zip", zipOf(10)).andExpect(status().isForbidden());
		mvc.perform(get(CHAPTERS + "?course=ewallet").with(signedInAs(member))).andExpect(status().isForbidden());
		mvc.perform(get(CHAPTERS + "?course=ewallet")).andExpect(status().isUnauthorized());
	}

	@Test
	void givenBadUploads_thenRefused_withoutQuotingTheText() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		chapter(owner, 2, true, "placeholder-body", SVG).andExpect(status().isBadRequest())
			.andExpect(content().string(not(containsString("placeholder-body"))));
		chapter(owner, 2, false, "placeholder-body", "<svg xmlns='http://www.w3.org/2000/svg'><script/></svg>")
			.andExpect(status().isBadRequest());
		zip(owner, "a.zip", zipOf(10)).andExpect(status().isNotFound()); // no such chapter yet
		chapter(owner, 2, false, "x", SVG).andExpect(status().isNoContent());
		byte[] text = new byte[10];
		Arrays.fill(text, (byte) 'a');
		zip(owner, "a.zip", text).andExpect(status().isBadRequest());
		zip(owner, "..%2Fa.zip", zipOf(10)).andExpect(status().isBadRequest());
		zip(owner, "a.zip", zipOf(5 * 1024 * 1024 + 1)).andExpect(status().isContentTooLarge());
	}

}
