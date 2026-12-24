package com.vinhnq.api.bugreport.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.admin.domain.SummaryCounts;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.util.Base64;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.Set;
import java.util.zip.CRC32;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

/** BDD: "Góp ý & báo lỗi" and mentor requests — public POST /api/bug-reports and the admin triage under /api/admin/bug-reports. */
class BugReportsTest extends IntegrationTestSupport {

	private static final String ADMIN_MAIL = "contact@steelreed.com";

	/** A 1×1 PNG with a tEXt chunk ("Author" → "secret-gps") that must be stripped. */
	private static final byte[] PNG_WITH_TEXT = png();

	/** Each test sends from its own IP, so the per-IP hourly limit of one test never leaks into another. */
	private String ip;

	@BeforeEach
	void setUp() {
		ip = "10." + ThreadLocalRandom.current().nextInt(256) + "." + ThreadLocalRandom.current().nextInt(256) + "."
				+ ThreadLocalRandom.current().nextInt(1, 255);
	}

	@Test
	void givenGuest_whenSendingBugWithContext_then201AndStoredCleanWithoutEcho() throws Exception {
		String body = """
				{"kind":"BUG","message":"Bấm Chạy ở bài SQL không có gì xảy ra","expected":"Thấy kết quả",
				 "steps":"Mở /practice/sql/ rồi bấm Chạy","email":"Guest@Example.com",
				 "context":{"url":"https://steelreed.com/practice/sql/x/?tab=run&token=abc123&email=a@b.co#top",
				            "locale":"vi","viewport":"390x844","appVersion":"abc1234",
				            "consoleErrors":["TypeError: x is undefined for me@mail.com","Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig"]}}""";

		String response = send(body, null).andExpect(status().isCreated())
			.andExpect(jsonPath("$.id").isNumber())
			.andExpect(jsonPath("$.email").doesNotExist())
			.andExpect(jsonPath("$.message").doesNotExist())
			.andReturn()
			.getResponse()
			.getContentAsString();
		long id = ((Number) JsonPath.read(response, "$.id")).longValue();

		Map<String, Object> row = jdbc.queryForMap("select * from bug_report where id = ?", id);
		assertThat(row.get("kind")).isEqualTo("BUG");
		assertThat(row.get("status")).isEqualTo("NEW");
		assertThat(row.get("email")).isEqualTo("guest@example.com");
		assertThat(row.get("user_id")).isNull();
		assertThat(row.get("page_url")).isEqualTo("/practice/sql/x/?tab=run");
		assertThat(row.get("locale")).isEqualTo("vi");
		assertThat(row.get("viewport")).isEqualTo("390x844");
		assertThat(row.get("user_agent")).isEqualTo("JUnit-Agent/1.0");
		assertThat((String) row.get("console_errors")).contains("[email]")
			.contains("[token]")
			.doesNotContain("me@mail.com")
			.doesNotContain("eyJhbGci");
		assertThat((String) row.get("ip_hash")).hasSize(64).doesNotContain(ip);
	}

	@Test
	void givenMember_whenSendingFeedback_thenUserIdComesFromSessionNotBody() throws Exception {
		AppUser member = existingUser();
		String response = send("""
				{"kind":"FEEDBACK","message":"Thêm chế độ tối cho sơ đồ nhé","userId":1}""", member)
			.andExpect(status().isCreated())
			.andReturn()
			.getResponse()
			.getContentAsString();
		long id = ((Number) JsonPath.read(response, "$.id")).longValue();

		assertThat(jdbc.queryForObject("select user_id from bug_report where id = ?", Long.class, id))
			.isEqualTo(member.id());
	}

	@Test
	void givenInvalidPayloads_whenSending_then400() throws Exception {
		send("{\"kind\":\"BUG\",\"message\":\"short\"}", null).andExpect(status().isBadRequest());
		send("{\"kind\":\"BUG\",\"message\":\"          abc       \"}", null).andExpect(status().isBadRequest());
		send("{\"kind\":\"BUG\",\"message\":\"" + "x".repeat(2001) + "\"}", null).andExpect(status().isBadRequest());
		send("{\"kind\":\"OTHER\",\"message\":\"Một lỗi đủ dài để gửi\"}", null).andExpect(status().isBadRequest());
		send("{\"message\":\"Một lỗi đủ dài để gửi\"}", null).andExpect(status().isBadRequest());
		send("{\"kind\":\"BUG\",\"message\":\"Một lỗi đủ dài để gửi\",\"email\":\"not-an-email\"}", null)
			.andExpect(status().isBadRequest());
		send("{\"kind\":\"BUG\",\"message\":\"Một lỗi đủ dài để gửi\",\"screenshot\":\""
				+ Base64.getEncoder().encodeToString("GIF89a not allowed".getBytes()) + "\"}", null)
			.andExpect(status().isBadRequest());
	}

	@Test
	void givenNoCsrfToken_whenGuestSends_then403() throws Exception {
		mvc.perform(post("/api/bug-reports").contentType(MediaType.APPLICATION_JSON)
			.header("CF-Connecting-IP", ip)
			.content("{\"kind\":\"BUG\",\"message\":\"Một lỗi đủ dài để gửi\"}")).andExpect(status().isForbidden());
	}

	@Test
	void givenBodyOver3Mb_whenSending_then413() throws Exception {
		String big = "A".repeat(3 * 1024 * 1024 + 10);
		send("{\"kind\":\"BUG\",\"message\":\"Một lỗi đủ dài để gửi\",\"screenshot\":\"" + big + "\"}", null)
			.andExpect(status().isPayloadTooLarge());
	}

	@Test
	void givenPngScreenshotWithMetadata_whenSending_thenStoredStrippedAndServedToAdminsOnly() throws Exception {
		String response = send("{\"kind\":\"BUG\",\"message\":\"Ảnh chụp lỗi giao diện\",\"screenshot\":\"data:image/png;base64,"
				+ Base64.getEncoder().encodeToString(PNG_WITH_TEXT) + "\"}", null)
			.andExpect(status().isCreated())
			.andReturn()
			.getResponse()
			.getContentAsString();
		long id = ((Number) JsonPath.read(response, "$.id")).longValue();

		byte[] stored = jdbc.queryForObject("select bytes from bug_report_screenshot where report_id = ?", byte[].class,
				id);
		assertThat(new String(stored, StandardCharsets.ISO_8859_1)).doesNotContain("secret")
			.doesNotContain("tEXt");
		mvc.perform(get("/api/admin/bug-reports/" + id + "/screenshot").with(signedInAs(existingUser(SystemRole.EDITOR))))
			.andExpect(status().isOk())
			.andExpect(content().contentType("image/png"))
			.andExpect(header().string("Cache-Control", "no-store"))
			.andExpect(content().bytes(stored));
		mvc.perform(get("/api/admin/bug-reports/" + id + "/screenshot").with(signedInAs(existingUser())))
			.andExpect(status().isForbidden());
		mvc.perform(get("/api/admin/bug-reports/" + id + "/screenshot")).andExpect(status().isUnauthorized());
	}

	@Test
	void givenFiveReportsThisHourFromOneIp_whenSendingSixth_then429WithRetryAfter() throws Exception {
		for (int i = 0; i < 5; i++) {
			send("{\"kind\":\"FEEDBACK\",\"message\":\"Góp ý số " + i + " đủ dài\"}", null).andExpect(status().isCreated());
		}

		send("{\"kind\":\"FEEDBACK\",\"message\":\"Góp ý thứ sáu đủ dài\"}", null).andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.error").value("rate_limited"))
			.andExpect(header().exists("Retry-After"));
	}

	@Test
	void givenMemberAtLimit_whenSendingFromAnotherIp_thenStill429() throws Exception {
		AppUser member = existingUser();
		for (int i = 0; i < 5; i++) {
			ip = "10.9." + i + "." + ThreadLocalRandom.current().nextInt(1, 255);
			send("{\"kind\":\"BUG\",\"message\":\"Báo lỗi số " + i + " đủ dài\"}", member).andExpect(status().isCreated());
		}
		ip = "10.8.8." + ThreadLocalRandom.current().nextInt(1, 255);

		send("{\"kind\":\"BUG\",\"message\":\"Báo lỗi thứ sáu đủ dài\"}", member).andExpect(status().isTooManyRequests());
	}

	@Test
	void givenOldReports_whenOutsideTheHour_thenTheyDoNotCount() throws Exception {
		for (int i = 0; i < 5; i++) {
			send("{\"kind\":\"BUG\",\"message\":\"Báo lỗi cũ số " + i + "\"}", null).andExpect(status().isCreated());
		}
		jdbc.update("update bug_report set created_at = created_at - interval '61 minutes' where created_at > now() - interval '5 minutes' and message like 'Báo lỗi cũ số %'");

		send("{\"kind\":\"BUG\",\"message\":\"Báo lỗi mới sau một giờ\"}", null).andExpect(status().isCreated());
	}

	@Test
	void givenQuietHour_whenFirstReportArrives_thenOwnerGetsOneMailAndNotForTheNext() throws Exception {
		jdbc.update("update bug_report set created_at = created_at - interval '2 hours' where created_at > now() - interval '2 hours'");
		deliverMail();
		int before = mailbox.sentTo(ADMIN_MAIL).size();

		send("{\"kind\":\"BUG\",\"message\":\"Trang Lộ trình trắng xoá\",\"context\":{\"url\":\"/roadmap/\"}}", null)
			.andExpect(status().isCreated());
		send("{\"kind\":\"BUG\",\"message\":\"Thêm một lỗi trong cùng giờ\"}", null).andExpect(status().isCreated());
		deliverMail();

		assertThat(mailbox.sentTo(ADMIN_MAIL)).hasSize(before + 1);
		assertThat(mailbox.sentTo(ADMIN_MAIL).getLast().text()).contains("Trang Lộ trình trắng xoá").contains("/roadmap/");
	}

	/** Given a guest on /mentor/, when the form is sent, then the request is its own kind and only that filter finds it. */
	@Test
	void givenGuest_whenSendingAMentorRequest_thenStoredAsItsOwnKindForTheAdmin() throws Exception {
		String marker = "mentor-" + UUID.randomUUID().toString().substring(0, 8);
		String response = send(mentorRequest("Muốn ôn SQL trước khi phỏng vấn " + marker, "Hoc.Vien@Example.com"), null)
			.andExpect(status().isCreated())
			.andReturn()
			.getResponse()
			.getContentAsString();
		long id = ((Number) JsonPath.read(response, "$.id")).longValue();
		AppUser editor = existingUser(SystemRole.EDITOR);

		mvc.perform(get("/api/admin/bug-reports").param("q", marker).param("kind", "MENTOR").with(signedInAs(editor)))
			.andExpect(jsonPath("$.total").value(1))
			.andExpect(jsonPath("$.items[0].id").value(id))
			.andExpect(jsonPath("$.items[0].kind").value("MENTOR"))
			.andExpect(jsonPath("$.items[0].status").value("NEW"))
			.andExpect(jsonPath("$.items[0].email").value("hoc.vien@example.com"))
			.andExpect(jsonPath("$.items[0].pageUrl").value("/mentor/"))
			.andExpect(jsonPath("$.items[0].steps").value("Cần trong: Trong tháng này\nNhắn tin: Zalo 0900000000"));
		mvc.perform(get("/api/admin/bug-reports").param("q", marker).param("kind", "FEEDBACK").with(signedInAs(editor)))
			.andExpect(jsonPath("$.total").value(0));
	}

	/** Given no address to answer to, when a mentor request is sent, then 400; feedback without one is still fine. */
	@Test
	void givenNoEmail_whenSendingAMentorRequest_then400() throws Exception {
		send("{\"kind\":\"MENTOR\",\"message\":\"Muốn ôn SQL trước khi phỏng vấn\"}", null)
			.andExpect(status().isBadRequest());
		send(mentorRequest("Muốn ôn SQL trước khi phỏng vấn", "   "), existingUser()).andExpect(status().isBadRequest());
		send("{\"kind\":\"FEEDBACK\",\"message\":\"Góp ý không để lại email\"}", null).andExpect(status().isCreated());
	}

	/**
	 * Given a bug report already mailed this hour, when a mentor request arrives, then the owner still gets one mail with
	 * everything needed to answer; the next mentor request of that hour sends none.
	 */
	@Test
	void givenABugReportThisHour_whenAMentorRequestArrives_thenItsMailIsNotHeldBack() throws Exception {
		jdbc.update("update bug_report set created_at = created_at - interval '2 hours' where created_at > now() - interval '2 hours'");
		send("{\"kind\":\"BUG\",\"message\":\"Một lỗi vừa gửi trong giờ này\"}", null).andExpect(status().isCreated());
		deliverMail();
		int before = mailbox.sentTo(ADMIN_MAIL).size();
		String goal = "Mục tiêu dòng một\\ndòng hai " + "chi tiết ".repeat(40) + "hết";

		send(mentorRequest(goal, "nguoihoc@example.com"), null).andExpect(status().isCreated());
		send(mentorRequest("Người thứ hai trong cùng giờ", "khac@example.com"), null).andExpect(status().isCreated());
		deliverMail();

		assertThat(mailbox.sentTo(ADMIN_MAIL)).hasSize(before + 1);
		assertThat(mailbox.sentTo(ADMIN_MAIL).getLast().subject()).startsWith("Đăng ký Mentor 1:1 mới: Mục tiêu dòng một dòng hai")
			.doesNotContain("\n");
		assertThat(mailbox.sentTo(ADMIN_MAIL).getLast().text()).contains("nguoihoc@example.com")
			.contains("Cần trong: Trong tháng này")
			.contains("Nhắn tin: Zalo 0900000000")
			.contains("hết")
			.contains("/admin/content/feedback/?kind=MENTOR");
	}

	@Test
	void givenEditor_whenListingFilteringAndTriaging_thenStatusNoteAuditAndNoIpHash() throws Exception {
		String marker = "marker-" + UUID.randomUUID().toString().substring(0, 8);
		String response = send("{\"kind\":\"BUG\",\"message\":\"Lỗi hiển thị " + marker + "\",\"email\":\"r@example.com\"}",
				null)
			.andExpect(status().isCreated())
			.andReturn()
			.getResponse()
			.getContentAsString();
		long id = ((Number) JsonPath.read(response, "$.id")).longValue();
		AppUser editor = existingUser(SystemRole.EDITOR);

		mvc.perform(get("/api/admin/bug-reports").param("q", marker).param("kind", "BUG").param("status", "NEW")
			.with(signedInAs(editor)))
			.andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", "no-store"))
			.andExpect(jsonPath("$.total").value(1))
			.andExpect(jsonPath("$.items[0].id").value(id))
			.andExpect(jsonPath("$.items[0].email").value("r@example.com"))
			.andExpect(jsonPath("$.items[0].ipHash").doesNotExist())
			.andExpect(jsonPath("$.items[0].ip_hash").doesNotExist());
		mvc.perform(get("/api/admin/bug-reports").param("q", marker).param("kind", "FEEDBACK").with(signedInAs(editor)))
			.andExpect(jsonPath("$.total").value(0));

		mvc.perform(patch("/api/admin/bug-reports/" + id).with(signedInAs(editor))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"status\":\"IN_PROGRESS\",\"note\":\"Đang xem\"}"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("IN_PROGRESS"))
			.andExpect(jsonPath("$.adminNote").value("Đang xem"))
			.andExpect(jsonPath("$.handledBy").value(editor.id()));
		assertThat(auditRows("bug_report.update", "bug_report:" + id)).isEqualTo(1);

		mvc.perform(get("/api/admin/bug-reports").param("q", marker).param("status", "NEW").with(signedInAs(editor)))
			.andExpect(jsonPath("$.total").value(0));
		mvc.perform(get("/api/admin/bug-reports/" + id).with(signedInAs(editor)))
			.andExpect(jsonPath("$.status").value("IN_PROGRESS"))
			.andExpect(jsonPath("$.message").value("Lỗi hiển thị " + marker));
	}

	@Test
	void givenNewReport_whenEditorReadsSummary_thenBugReportsNewCounted() throws Exception {
		send("{\"kind\":\"FEEDBACK\",\"message\":\"Một góp ý để đếm\"}", null).andExpect(status().isCreated());

		mvc.perform(get("/api/admin/summary").with(signedInAs(existingUser(SystemRole.EDITOR))))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.bugReportsNew").isNumber());
		assertThat(new SummaryCounts(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7).visibleTo(Set.of("users.read")).bugReportsNew())
			.isNull();
		assertThat(new SummaryCounts(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7).visibleTo(Set.of("contributions.review"))
			.bugReportsNew()).isEqualTo(7L);
	}

	@Test
	void givenMember_whenCallingAdminEndpoints_then403() throws Exception {
		AppUser member = existingUser();
		mvc.perform(get("/api/admin/bug-reports").with(signedInAs(member))).andExpect(status().isForbidden());
		mvc.perform(get("/api/admin/bug-reports/1").with(signedInAs(member))).andExpect(status().isForbidden());
		mvc.perform(patch("/api/admin/bug-reports/1").with(signedInAs(member))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"status\":\"FIXED\"}")).andExpect(status().isForbidden());
	}

	@Test
	void givenUnknownReport_whenEditorUpdates_then404() throws Exception {
		mvc.perform(patch("/api/admin/bug-reports/999999999").with(signedInAs(existingUser(SystemRole.EDITOR)))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"status\":\"FIXED\"}")).andExpect(status().isNotFound());
	}

	@Test
	void givenStaffList_whenListing_thenEveryRowHasNoIpHashField() throws Exception {
		mvc.perform(get("/api/admin/bug-reports").with(signedInAs(existingUser(SystemRole.ADMIN))))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.items[*]", not(hasItem(org.hamcrest.Matchers.hasKey("ipHash")))));
	}

	static byte[] png() {
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		out.writeBytes(new byte[] { (byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n' });
		chunk(out, "IHDR", new byte[] { 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0 });
		chunk(out, "tEXt", "Author\0secret-gps".getBytes(StandardCharsets.ISO_8859_1));
		chunk(out, "IDAT", new byte[] { 0x78, (byte) 0xda, 0x63, 0x60, 0x60, 0x60, (byte) 0xf8, 0x0f, 0x00, 0x01, 0x04,
				0x01, 0x00 });
		chunk(out, "IEND", new byte[0]);
		return out.toByteArray();
	}

	private static void chunk(ByteArrayOutputStream out, String type, byte[] data) {
		byte[] name = type.getBytes(StandardCharsets.US_ASCII);
		out.writeBytes(new byte[] { (byte) (data.length >>> 24), (byte) (data.length >>> 16), (byte) (data.length >>> 8),
				(byte) data.length });
		out.writeBytes(name);
		out.writeBytes(data);
		CRC32 crc = new CRC32();
		crc.update(name);
		crc.update(data);
		long value = crc.getValue();
		out.writeBytes(new byte[] { (byte) (value >>> 24), (byte) (value >>> 16), (byte) (value >>> 8), (byte) value });
	}

	/** What the form of /mentor/ posts: the goal, the other answers as labelled lines, the reply address and the page. */
	private static String mentorRequest(String goal, String email) {
		return """
				{"kind":"MENTOR","message":"%s","steps":"Cần trong: Trong tháng này\\nNhắn tin: Zalo 0900000000",
				 "email":"%s","context":{"url":"/mentor/","locale":"vi","viewport":"390x844"}}""".formatted(goal, email);
	}

	private ResultActions send(String body, AppUser user) throws Exception {
		MockHttpServletRequestBuilder request = post("/api/bug-reports").with(xsrf())
			.header("CF-Connecting-IP", ip)
			.header("User-Agent", "JUnit-Agent/1.0")
			.contentType(MediaType.APPLICATION_JSON)
			.content(body);
		if (user != null) {
			RequestPostProcessor session = signedInAs(user);
			request = request.with(session);
		}
		return mvc.perform(request);
	}

}
