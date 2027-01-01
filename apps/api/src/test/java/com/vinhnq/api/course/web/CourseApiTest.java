package com.vinhnq.api.course.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.pro.application.EntitlementService;
import com.vinhnq.api.pro.domain.EntitlementSource;
import com.vinhnq.api.pro.domain.PlanTier;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Buying and reading the e-wallet course. Chapter 1 is free, chapter 2 is paid, chapter 3 is not published. All text
 * here is made up: the real course never enters this (public) repo.
 *
 * <pre>
 * Who                         chapter 1   chapter 2 (text, zip)
 * guest / member / Pro        yes         403 course_required
 * Max bought (1, 3, 12 mo.)  yes         yes while it runs; 403 once expired or revoked, or before it starts
 * gifted Max                  yes         403
 * buyer                       yes         yes, for good
 * anyone, flag STAFF          404         404 (staff: yes)
 * anyone, chapter 3           404 (staff who manage content: yes)
 * </pre>
 */
class CourseApiTest extends IntegrationTestSupport {

	private static final String COURSE = "/api/courses/ewallet";

	private static final String PLAN = "COURSE_EWALLET";

	private static final String FREE_TEXT = "placeholder-free-text";

	private static final String PAID_TEXT = "placeholder-paid-text";

	private static final String DRAFT_TITLE = "placeholder-draft-title";

	private static final byte[] ZIP = { 'P', 'K', 3, 4, 20, 0, 1, 2, 3 };

	@Autowired
	EntitlementService entitlements;

	@Autowired
	TransactionTemplate tx;

	@BeforeEach
	void launchedWithThreeChapters() {
		setFlag("course", "EVERYONE");
		chapter(1, "Placeholder one", true, true, FREE_TEXT);
		chapter(2, "Placeholder two", false, true, PAID_TEXT);
		chapter(3, DRAFT_TITLE, false, false, "placeholder-draft-text");
		for (int number : new int[] { 1, 2, 3 }) {
			jdbc.update("insert into course_file (course, chapter, kind, name, size, sha256, content) values "
					+ "('ewallet', ?, 'starter', ?, ?, repeat('0', 64), ?)", number, "ch0" + number + ".zip", ZIP.length, ZIP);
		}
	}

	@AfterEach
	void noChapters() {
		jdbc.update("delete from course_chapter where course in ('ewallet', 'git', 'enterprise', 'sql', 'security', 'kafka-redis')");
	}

	private void chapter(int number, String title, boolean free, boolean published, String body) {
		jdbc.update("insert into course_chapter (course, number, title, free, published, body) values "
				+ "('ewallet', ?, ?, ?, ?, ?)", number, title, free, published, body);
	}

	// --- helpers --------------------------------------------------------------------------------------------

	private ResultActions read(AppUser user, String path) throws Exception {
		var request = get(COURSE + path);
		return mvc.perform(user == null ? request : request.with(signedInAs(user)));
	}

	private ResultActions order(AppUser user, String plan) throws Exception {
		return mvc.perform(post("/api/pro/orders").with(signedInAs(user))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"plan\":\"" + plan + "\"}"));
	}

	private static long transferId() {
		return Math.abs(UUID.randomUUID().getMostSignificantBits() % 1_000_000_000L);
	}

	private ResultActions pay(String code, int amount) throws Exception {
		return pay(transferId(), code, amount);
	}

	private ResultActions pay(long transferId, String code, int amount) throws Exception {
		String body = "{\"id\":" + transferId + ",\"gateway\":\"MBBank\",\"transferType\":\"in\",\"transferAmount\":" + amount
				+ ",\"code\":null,\"content\":\"MBVCB.1 " + code + " FT\",\"referenceCode\":\"FT" + code + "\"}";
		return mvc.perform(post("/api/payments/sepay").header("Authorization", "Apikey test-sepay-key")
			.contentType(MediaType.APPLICATION_JSON)
			.content(body));
	}

	private int owned(AppUser user) {
		return jdbc.queryForObject("select count(*) from course_entitlement where user_id = ?", Integer.class, user.id());
	}

	private String holdReason(long transferId) {
		return jdbc.queryForObject("select reason from bank_transfer where provider_ref = ?", String.class,
				"sepay:" + transferId);
	}

	private static String json(ResultActions result, String path) throws Exception {
		return JsonPath.read(result.andReturn().getResponse().getContentAsString(), path).toString();
	}

	/** Orders and pays; returns the order code. */
	private String buy(AppUser user, String plan) throws Exception {
		ResultActions created = order(user, plan).andExpect(status().isCreated());
		String code = json(created, "$.code");
		pay(code, Integer.parseInt(json(created, "$.amountVnd"))).andExpect(jsonPath("$.result").value("CONFIRMED"));
		return code;
	}

	private AppUser maxMember(String plan) throws Exception {
		setFlag("pro_max", "EVERYONE");
		AppUser user = existingUser();
		buy(user, plan);
		return user;
	}

	private void expectPaidChapterClosed(AppUser user) throws Exception {
		read(user, "/chapters/2").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("course_required"))
			.andExpect(content().string(not(containsString(PAID_TEXT))));
		read(user, "/chapters/2/files/starter").andExpect(status().isForbidden());
		read(user, "").andExpect(status().isOk())
			.andExpect(jsonPath("$.access.full").value(false))
			.andExpect(jsonPath("$.chapters[1].readable").value(false))
			.andExpect(content().string(not(containsString(PAID_TEXT))));
		read(user, "/chapters/1").andExpect(status().isOk()).andExpect(jsonPath("$.body").value(FREE_TEXT));
	}

	private void expectPaidChapterOpen(AppUser user) throws Exception {
		read(user, "/chapters/2").andExpect(status().isOk())
			.andExpect(jsonPath("$.body").value(PAID_TEXT))
			.andExpect(header().string("Cache-Control", containsString("no-store")));
		read(user, "/chapters/2/files/starter").andExpect(status().isOk()).andExpect(content().bytes(ZIP));
		read(user, "").andExpect(jsonPath("$.access.full").value(true))
			.andExpect(jsonPath("$.chapters[1].readable").value(true));
	}

	// --- free course and samples ----------------------------------------------------------------------------

	private void gitChapter(int number, boolean free, boolean published) {
		jdbc.update("insert into course_chapter (course, number, title, free, published, body) values ('git', ?, 'Git', ?, ?, ?)",
				number, free, published, PAID_TEXT);
	}

	private ResultActions git(AppUser user, String path) throws Exception {
		var request = get("/api/courses/git" + path);
		return mvc.perform(user == null ? request : request.with(signedInAs(user)));
	}

	@Test
	void givenFreeCourse_thenGuestsReadChapterOne_andAnyMemberWhoJoinsReadsAllOfIt() throws Exception {
		gitChapter(1, true, true);
		gitChapter(2, false, true);
		gitChapter(3, false, false);
		git(null, "").andExpect(status().isOk())
			.andExpect(jsonPath("$.free").value(true))
			.andExpect(jsonPath("$.priceVnd").doesNotExist())
			.andExpect(jsonPath("$.chapters.length()").value(2))
			.andExpect(jsonPath("$.chapters[1].readable").value(false));
		git(null, "/chapters/1").andExpect(status().isOk());
		git(null, "/chapters/2").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("sign_in_required"))
			.andExpect(content().string(not(containsString(PAID_TEXT))));
		AppUser member = existingUser();
		git(member, "").andExpect(jsonPath("$.access.full").value(false)).andExpect(jsonPath("$.joined").value(false));
		git(member, "/chapters/1").andExpect(status().isOk());
		git(member, "/chapters/2").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("join_required"))
			.andExpect(content().string(not(containsString(PAID_TEXT))));
		git(member, "").andExpect(jsonPath("$.joined").value(false));
		join("git", member).andExpect(status().isOk());
		join("git", member).andExpect(status().isOk());
		git(member, "").andExpect(jsonPath("$.access.full").value(true))
			.andExpect(jsonPath("$.access.owned").value(false))
			.andExpect(jsonPath("$.joined").value(true))
			.andExpect(jsonPath("$.learners").doesNotExist());
		git(member, "/chapters/2").andExpect(status().isOk());
		git(member, "/chapters/3").andExpect(status().isNotFound());
		// Reading the free course opens nothing of the paid one.
		expectPaidChapterClosed(member);
	}

	@Test
	void givenPaidChapter_whenAGuestAsksForTheSample_thenOpeningAndOneQuestion_andNothingElse() throws Exception {
		jdbc.update("update course_chapter set body = ? where course = 'ewallet' and number = 2", """
				Lead.

				## 1. Problem

				Why it breaks.

				```text
				## 2. Not a heading
				```

				## 2. Fix

				SECRET-FIX

				## Người phỏng vấn hỏi

				Intro.

				### 1. First?

				Answer one.

				### 2. Second?

				SECRET-ANSWER
				""");
		read(null, "/chapters/2/preview").andExpect(status().isOk())
			.andExpect(jsonPath("$.opening").value(containsString("Not a heading")))
			.andExpect(jsonPath("$.question").value("### 1. First?\n\nAnswer one."))
			.andExpect(content().string(not(containsString("SECRET"))));
		read(null, "/chapters/3/preview").andExpect(status().isNotFound());
		setFlag("course", "STAFF");
		read(null, "/chapters/2/preview").andExpect(status().isNotFound());
	}

	@Test
	void givenAChapterWithoutTheHeadings_whenAskedForTheSample_thenEmpty_neverTheWholeText() throws Exception {
		read(null, "/chapters/2/preview").andExpect(status().isOk())
			.andExpect(jsonPath("$.opening").value(""))
			.andExpect(jsonPath("$.question").value(""));
	}

	// --- reading --------------------------------------------------------------------------------------------

	@Test
	void givenGuest_whenOpensTheCourse_thenOutlineAndChapterOne_butNoPaidText() throws Exception {
		read(null, "").andExpect(status().isOk())
			.andExpect(jsonPath("$.priceVnd").value(99000))
			.andExpect(jsonPath("$.listPriceVnd").value(149000))
			.andExpect(jsonPath("$.plan").value(PLAN))
			.andExpect(jsonPath("$.chapters.length()").value(2))
			.andExpect(jsonPath("$.chapters[0].readable").value(true))
			.andExpect(content().string(not(containsString(FREE_TEXT))))
			.andExpect(content().string(not(containsString(DRAFT_TITLE))))
			.andExpect(header().string("Cache-Control", containsString("no-store")))
			.andExpect(header().string("Cache-Control", containsString("private")));
		expectPaidChapterClosed(null);
	}

	@Test
	void givenNumberedHeadings_thenTheOutlineListsThemInOrder_andNothingElseOfTheText() throws Exception {
		jdbc.update("update course_chapter set body = ? where course = 'ewallet' and number = 2",
				PAID_TEXT + "\n\n## 1. First `lesson`\n\n" + PAID_TEXT + "\n\n### 1. Smaller\n\n## 2. Second\r\n" + PAID_TEXT
						+ "\n## Not numbered\n");

		read(null, "").andExpect(status().isOk())
			.andExpect(jsonPath("$.chapters[0].lessons.length()").value(0))
			.andExpect(jsonPath("$.chapters[1].lessons.length()").value(2))
			.andExpect(jsonPath("$.chapters[1].lessons[0]").value("First `lesson`"))
			.andExpect(jsonPath("$.chapters[1].lessons[1]").value("Second"))
			.andExpect(content().string(not(containsString(PAID_TEXT))));
	}

	@Test
	void givenGuest_whenDownloadsTheFreeZip_thenAttachmentNeverCached() throws Exception {
		read(null, "/chapters/1/files/starter").andExpect(status().isOk())
			.andExpect(content().bytes(ZIP))
			.andExpect(content().contentType("application/zip"))
			.andExpect(header().string("Content-Disposition", "attachment; filename=\"ch01.zip\""))
			.andExpect(header().string("X-Content-Type-Options", "nosniff"))
			.andExpect(header().string("Cache-Control", containsString("no-store")));
		read(null, "/chapters/1/files/solution").andExpect(status().isNotFound());
		read(null, "/chapters/1/files/other").andExpect(status().isNotFound());
	}

	@Test
	void givenFreeMember_thenPaidChapterClosed() throws Exception {
		expectPaidChapterClosed(existingUser());
	}

	@Test
	void givenProMember_thenPaidChapterClosed() throws Exception {
		AppUser pro = existingUser();
		tx.executeWithoutResult(
				s -> entitlements.grant(pro.id(), EntitlementSource.MANUAL, null, null, null, "test", null));

		expectPaidChapterClosed(pro);
	}

	/** Since V104 every paid Max plan opens the course, the one-month plan included. */
	@Test
	void givenMaxBoughtForOneMonth_thenOpenWhileItRuns() throws Exception {
		AppUser max = maxMember("MAX_1M");
		expectPaidChapterOpen(max);
		read(max, "").andExpect(jsonPath("$.access.owned").value(false))
			.andExpect(jsonPath("$.access.maxUntil").isNotEmpty());
	}

	@Test
	void givenMaxBoughtForThreeMonths_thenOpenWhileItRuns_andClosedAfter() throws Exception {
		AppUser max = maxMember("MAX_3M");
		expectPaidChapterOpen(max);
		read(max, "").andExpect(jsonPath("$.access.owned").value(false))
			.andExpect(jsonPath("$.access.maxUntil").isNotEmpty());

		jdbc.update("update entitlement set starts_at = now() - interval '91 days', expires_at = now() - interval '1 day' "
				+ "where user_id = ? and plan = 'MAX'", max.id());

		expectPaidChapterClosed(max);
	}

	@Test
	void givenMaxBoughtForAYear_thenOpen_andClosedOnceRevoked() throws Exception {
		AppUser max = maxMember("MAX_12M");
		expectPaidChapterOpen(max);

		jdbc.update("update entitlement set revoked_at = now() where user_id = ? and plan = 'MAX'", max.id());

		expectPaidChapterClosed(max);
	}

	@Test
	void givenThreeMonthsQueuedAfterOneMonth_thenOpenAcrossBothPeriods() throws Exception {
		AppUser max = maxMember("MAX_1M");
		buy(max, "MAX_3M");

		expectPaidChapterOpen(max);
		read(max, "").andExpect(jsonPath("$.access.maxUntil").isNotEmpty())
			.andExpect(jsonPath("$.access.maxFrom").doesNotExist());
	}

	@Test
	void givenGiftedMax_thenPaidChapterClosed() throws Exception {
		AppUser gifted = existingUser();
		tx.executeWithoutResult(
				s -> entitlements.grantDays(gifted.id(), PlanTier.MAX, EntitlementSource.GIFT, 90, "gift"));

		expectPaidChapterClosed(gifted);
	}

	@Test
	void givenUnpublishedChapter_thenOnlyContentStaffSeeIt() throws Exception {
		AppUser buyer = existingUser();
		buy(buyer, PLAN);
		for (AppUser user : new AppUser[] { null, buyer }) {
			read(user, "/chapters/3").andExpect(status().isNotFound());
			read(user, "/chapters/3/files/starter").andExpect(status().isNotFound());
			read(user, "").andExpect(jsonPath("$.chapters.length()").value(2));
		}

		AppUser owner = existingUser(SystemRole.OWNER);
		read(owner, "/chapters/3").andExpect(status().isOk());
		read(owner, "").andExpect(jsonPath("$.chapters[2].published").value(false));
	}

	// --- buying ---------------------------------------------------------------------------------------------

	@Test
	void givenMember_whenBuysTheCourse_thenOwnsItForGood_andGetsNoProTime() throws Exception {
		AppUser member = existingUser();

		ResultActions created = order(member, PLAN).andExpect(status().isCreated())
			.andExpect(jsonPath("$.amountVnd").value(99000))
			.andExpect(jsonPath("$.tier").value("COURSE"))
			.andExpect(jsonPath("$.months").value(0))
			.andExpect(jsonPath("$.qrPayload").isNotEmpty());
		expectPaidChapterClosed(member);
		pay(json(created, "$.code"), 99000).andExpect(jsonPath("$.result").value("CONFIRMED"));

		expectPaidChapterOpen(member);
		read(member, "").andExpect(jsonPath("$.access.owned").value(true));
		assertThat(jdbc.queryForObject("select count(*) from entitlement where user_id = ?", Integer.class, member.id()))
			.isZero();
		assertThat(jdbc.queryForObject("select count(*) from notebook_entitlement where user_id = ?", Integer.class,
				member.id()))
			.isZero();
		assertThat(lastMailTo(member.email()).text()).contains("/courses/ewallet/");
	}

	@Test
	void givenOwner_whenOrdersTheCourseAgain_then409() throws Exception {
		AppUser buyer = existingUser();
		buy(buyer, PLAN);

		order(buyer, PLAN).andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("course_owned"));
		// Checkout does not offer it any more.
		mvc.perform(get("/api/pro/status").with(signedInAs(buyer))).andExpect(jsonPath("$.course").doesNotExist());
	}

	@Test
	void givenTwoOpenedOrders_whenBothArePaid_thenTheSecondWaitsForARefund() throws Exception {
		AppUser buyer = existingUser();
		String first = json(order(buyer, PLAN), "$.code");
		order(buyer, "PRO_3M").andExpect(status().isCreated()); // replaces the first order
		jdbc.update("update payment_order set expires_at = now() where code = ?", first); // so it is not reopened
		String second = json(order(buyer, PLAN).andExpect(status().isCreated()), "$.code");
		assertThat(second).isNotEqualTo(first);
		pay(second, 99000).andExpect(jsonPath("$.result").value("CONFIRMED"));

		pay(first, 99000).andExpect(jsonPath("$.result").value("UNMATCHED"));

		assertThat(jdbc.queryForObject("select status from payment_order where code = ?", String.class, first))
			.isNotEqualTo("CONFIRMED");
		assertThat(jdbc.queryForObject("select note from bank_transfer where order_code = ?", String.class, first))
			.isEqualTo("COURSE_OWNED");
		// By hand too: the admin cannot turn it into a second purchase.
		mvc.perform(post("/api/admin/pro/orders/" + second + "/confirm").with(signedInAs(existingUser(SystemRole.ADMIN)))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"bankRef\":\"FT26" + second + "\"}")).andExpect(status().isOk());
		jdbc.update("update payment_order set status = 'PENDING', cancelled_at = null, cancel_reason = null where code = ?",
				first);
		mvc.perform(post("/api/admin/pro/orders/" + first + "/confirm").with(signedInAs(existingUser(SystemRole.ADMIN)))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"bankRef\":\"FT26" + first + "\"}")).andExpect(status().isConflict());
	}

	@Test
	void givenTooLittleOrTooMuchMoney_thenCourseStaysClosed_untilTheAdminMatchesTheTransfer() throws Exception {
		AppUser member = existingUser();
		String code = json(order(member, PLAN), "$.code");
		long under = transferId();
		long over = transferId();

		pay(under, code, 98000).andExpect(jsonPath("$.result").value("UNMATCHED"));
		pay(over, code, 149000).andExpect(jsonPath("$.result").value("UNMATCHED"));

		assertThat(holdReason(under)).isEqualTo("AMOUNT");
		assertThat(holdReason(over)).isEqualTo("AMOUNT");
		expectPaidChapterClosed(member);

		long queued = jdbc.queryForObject("select id from bank_transfer where provider_ref = ?", Long.class,
				"sepay:" + over);
		mvc.perform(post("/api/admin/pro/transfers/" + queued + "/match")
			.with(signedInAs(existingUser(SystemRole.ADMIN)))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"orderCode\":\"" + code + "\"}")).andExpect(status().isOk());
		expectPaidChapterOpen(member);
	}

	@Test
	void givenPaidCourse_whenTheBankRepeatsItOrTheMemberPaysAgain_thenOneCourse_andTheExtraMoneyIsKept()
			throws Exception {
		AppUser member = existingUser();
		String code = json(order(member, PLAN), "$.code");
		long first = transferId();
		long second = transferId();

		pay(first, code, 99000).andExpect(jsonPath("$.result").value("CONFIRMED"));
		pay(first, code, 99000).andExpect(jsonPath("$.result").value("DUPLICATE"));
		pay(second, code, 99000).andExpect(jsonPath("$.result").value("DUPLICATE"));

		assertThat(owned(member)).isEqualTo(1);
		assertThat(holdReason(second)).isEqualTo("ALREADY_PAID");
		assertThat(jdbc.queryForObject("select count(*) from bank_transfer where provider_ref = ?", Integer.class,
				"sepay:" + first))
			.isZero();
	}

	@Test
	void givenOneTransferDeliveredTwiceAtOnce_thenOneCourse_andNothingKept() throws Exception {
		AppUser member = existingUser();
		String code = json(order(member, PLAN), "$.code");
		long transfer = transferId();

		List<String> results;
		try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
			Callable<String> delivery = () -> json(pay(transfer, code, 99000), "$.result");
			Future<String> one = pool.submit(delivery);
			Future<String> two = pool.submit(delivery);
			results = List.of(one.get(30, TimeUnit.SECONDS), two.get(30, TimeUnit.SECONDS));
		}

		assertThat(results).containsExactlyInAnyOrder("CONFIRMED", "DUPLICATE");
		assertThat(owned(member)).isEqualTo(1);
		assertThat(jdbc.queryForObject("select count(*) from bank_transfer where provider_ref = ?", Integer.class,
				"sepay:" + transfer))
			.isZero();
	}

	@Test
	void givenExpiredOrder_whenPaidWithin14Days_thenOpen_andLaterItWaitsForTheAdmin() throws Exception {
		AppUser late = existingUser();
		String lateCode = json(order(late, PLAN), "$.code");
		jdbc.update("update payment_order set status = 'EXPIRED', expires_at = now() - interval '13 days' where code = ?",
				lateCode);
		pay(lateCode, 99000).andExpect(jsonPath("$.result").value("CONFIRMED"));
		expectPaidChapterOpen(late);

		AppUser tooLate = existingUser();
		String oldCode = json(order(tooLate, PLAN), "$.code");
		jdbc.update("update payment_order set status = 'EXPIRED', expires_at = now() - interval '15 days' where code = ?",
				oldCode);
		pay(oldCode, 99000).andExpect(jsonPath("$.result").value("UNMATCHED"));
		expectPaidChapterClosed(tooLate);
	}

	@Test
	void givenSwitchToAPlan_whenTheOldCourseQrIsPaid_thenTheCourseOpens_andNoProTime() throws Exception {
		AppUser member = existingUser();
		String course = json(order(member, PLAN), "$.code");
		order(member, "PRO_3M").andExpect(status().isCreated());

		pay(course, 99000).andExpect(jsonPath("$.result").value("CONFIRMED"));

		expectPaidChapterOpen(member);
		mvc.perform(get("/api/me").with(signedInAs(member))).andExpect(jsonPath("$.tier").value("MEMBER"));
	}

	@Test
	void givenProMember_whenBuysTheCourse_thenProEndsTheSameDay_andTheWeekPlanTakesNothingOff() throws Exception {
		AppUser pro = existingUser();
		// Other test classes switch this plan off in the shared database.
		boolean wasActive = jdbc.queryForObject("select active from pro_plan where code = 'PRO_7D'", Boolean.class);
		jdbc.update("update pro_plan set active = true, available_from = null where code = 'PRO_7D'");
		try {
			buy(pro, "PRO_7D");
		}
		finally {
			jdbc.update("update pro_plan set active = ? where code = 'PRO_7D'", wasActive);
		}
		String ends = "select max(expires_at)::text from entitlement where user_id = ?";
		String before = jdbc.queryForObject(ends, String.class, pro.id());

		ResultActions created = order(pro, PLAN).andExpect(status().isCreated())
			.andExpect(jsonPath("$.amountVnd").value(99000));
		pay(json(created, "$.code"), 99000).andExpect(jsonPath("$.result").value("CONFIRMED"));

		assertThat(jdbc.queryForObject(ends, String.class, pro.id())).isEqualTo(before);
		expectPaidChapterOpen(pro);
	}

	@Test
	void givenAProDiscountCode_whenOrdersTheCourse_thenFullPriceOrRefused_neverDiscounted() throws Exception {
		AppUser member = existingUser();
		// Filled in by checkout itself: ignored. Typed by the member and unknown: refused.
		orderWithCode(member, "NOEL69K").andExpect(status().isCreated()).andExpect(jsonPath("$.amountVnd").value(99000));
		orderWithCode(existingUser(), "KHONGCO1").andExpect(status().is4xxClientError());
	}

	private ResultActions orderWithCode(AppUser user, String voucher) throws Exception {
		return mvc.perform(post("/api/pro/orders").with(signedInAs(user))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"plan\":\"" + PLAN + "\",\"voucher\":\"" + voucher + "\"}"));
	}

	@Test
	void givenMaxThatIncludesTheCourse_whenBuysIt_thenKeepsItAfterMaxEnds() throws Exception {
		AppUser max = maxMember("MAX_3M");
		buy(max, PLAN);

		jdbc.update("update entitlement set revoked_at = now() where user_id = ?", max.id());

		expectPaidChapterOpen(max);
	}

	@Test
	void givenLaunched_thenTheCourseIsNotInThePlanListsNorTheNotebooks() throws Exception {
		mvc.perform(get("/api/pro/plans")).andExpect(content().string(not(containsString(PLAN))));
		mvc.perform(get("/api/pro/status").with(signedInAs(existingUser())))
			.andExpect(jsonPath("$.plans[?(@.code == 'COURSE_EWALLET')]").isEmpty())
			.andExpect(jsonPath("$.course.code").value(PLAN))
			.andExpect(jsonPath("$.course.priceVnd").value(99000))
			.andExpect(jsonPath("$.course.listPriceVnd").value(149000));
		setFlag("notebook", "EVERYONE");
		mvc.perform(get("/api/notebooks/catalog")).andExpect(content().string(not(containsString("ewallet"))));
	}

	// --- two paid courses -------------------------------------------------------------------------------------

	private void firstChapterOf(String course, boolean published) {
		jdbc.update("insert into course_chapter (course, number, title, free, published, body) values "
				+ "(?, 1, 'Placeholder', true, ?, 'placeholder')", course, published);
	}

	@ParameterizedTest
	@CsvSource({ "enterprise,COURSE_COMPANY", "sql,COURSE_SQL", "security,COURSE_SECURITY", "kafka-redis,COURSE_KAFKA" })
	void givenACourseWithoutAPublishedChapter_thenItIsNotOfferedNorSold(String slug, String plan) throws Exception {
		firstChapterOf(slug, false);
		AppUser member = existingUser();
		mvc.perform(get("/api/courses/" + slug))
			.andExpect(jsonPath("$.chapters").isEmpty())
			.andExpect(jsonPath("$.priceVnd").doesNotExist());
		mvc.perform(get("/api/pro/status").with(signedInAs(member)))
			.andExpect(jsonPath("$.courses.length()").value(1))
			.andExpect(jsonPath("$.courses[0].slug").value("ewallet"));
		order(member, plan).andExpect(status().isBadRequest());
	}

	@ParameterizedTest
	@CsvSource({ "enterprise,COURSE_COMPANY", "sql,COURSE_SQL", "security,COURSE_SECURITY", "kafka-redis,COURSE_KAFKA" })
	void givenTwoCoursesOnSale_whenOneIsBought_thenOnlyThatOneOpens_andTheOtherIsStillOffered(String slug, String plan) throws Exception {
		firstChapterOf(slug, true);
		AppUser member = existingUser();
		mvc.perform(get("/api/courses/" + slug)).andExpect(jsonPath("$.priceVnd").value(99000));
		mvc.perform(get("/api/pro/status").with(signedInAs(member)))
			.andExpect(jsonPath("$.course.slug").value("ewallet"))
			.andExpect(jsonPath("$.courses[*].slug", org.hamcrest.Matchers.contains("ewallet", slug)));

		buy(member, plan);

		expectPaidChapterClosed(member);
		mvc.perform(get("/api/courses/" + slug).with(signedInAs(member)))
			.andExpect(jsonPath("$.access.owned").value(true));
		mvc.perform(get("/api/pro/status").with(signedInAs(member)))
			.andExpect(jsonPath("$.courses[*].slug", org.hamcrest.Matchers.contains("ewallet")));
	}

	// --- hidden ---------------------------------------------------------------------------------------------

	@Test
	void givenStaffOnlyFlag_thenEveryoneElseGets404_andCannotOrder() throws Exception {
		AppUser buyer = existingUser();
		buy(buyer, PLAN);
		setFlag("course", "STAFF");

		for (AppUser user : new AppUser[] { null, existingUser(), buyer }) {
			for (String path : new String[] { "", "/chapters/1", "/chapters/2", "/chapters/1/files/starter" }) {
				read(user, path).andExpect(status().isNotFound());
			}
		}
		order(existingUser(), PLAN).andExpect(status().isBadRequest());
		mvc.perform(get("/api/pro/status").with(signedInAs(existingUser())))
			.andExpect(content().string(not(containsString(PLAN))));
		mvc.perform(put(COURSE + "/chapters/1/done").with(signedInAs(buyer))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"done\":true}")).andExpect(status().isNotFound());
		mvc.perform(get("/api/auth/session").with(signedInAs(buyer))).andExpect(jsonPath("$.course").value(false));

		AppUser owner = existingUser(SystemRole.OWNER);
		expectPaidChapterOpen(owner);
		order(owner, PLAN).andExpect(status().isCreated());
		mvc.perform(get("/api/auth/session").with(signedInAs(owner))).andExpect(jsonPath("$.course").value(true));
	}

	@Test
	void givenOrderOpenedBeforeTheFlagClosed_whenPaid_thenStillGranted() throws Exception {
		AppUser member = existingUser();
		String code = json(order(member, PLAN), "$.code");
		setFlag("course", "OFF");

		pay(code, 99000).andExpect(jsonPath("$.result").value("CONFIRMED"));

		setFlag("course", "EVERYONE");
		expectPaidChapterOpen(member);
	}

	// --- joining --------------------------------------------------------------------------------------------

	private ResultActions join(String course, AppUser user) throws Exception {
		return mvc.perform(post("/api/courses/" + course + "/join").with(signedInAs(user)).with(xsrf()));
	}

	private ResultActions learners(AppUser admin, String query) throws Exception {
		return mvc.perform(get("/api/admin/courses/learners?" + query).with(signedInAs(admin)));
	}

	@Test
	void givenGuest_whenJoins_then401_andTheJoinOpensNoPaidChapter() throws Exception {
		mvc.perform(post(COURSE + "/join").with(xsrf())).andExpect(status().isUnauthorized());
		AppUser member = existingUser();
		join("ewallet", member).andExpect(status().isOk());
		expectPaidChapterClosed(member);
	}

	@Test
	void givenTrialReader_whenBuys_thenListedAsBought_withProgressAndLastChapter() throws Exception {
		AppUser admin = existingUser(SystemRole.OWNER);
		AppUser member = existingUser();
		String who = "course=ewallet&q=" + member.email();
		learners(admin, who).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(0));

		read(member, "/chapters/1").andExpect(status().isOk());
		learners(admin, who).andExpect(jsonPath("$.total").value(1))
			.andExpect(jsonPath("$.items[0].via").value("TRIAL"))
			.andExpect(jsonPath("$.items[0].lastChapter").value(1))
			.andExpect(jsonPath("$.items[0].done").value(0));

		pay(JsonPath.read(order(member, PLAN).andReturn().getResponse().getContentAsString(), "$.code"), 99000);
		read(member, "/chapters/2").andExpect(status().isOk());
		done(member, 2, true).andExpect(status().isOk());
		learners(admin, who + "&via=BOUGHT").andExpect(jsonPath("$.items[0].userId").value(member.id()))
			.andExpect(jsonPath("$.items[0].email").value(member.email()))
			.andExpect(jsonPath("$.items[0].lastChapter").value(2))
			.andExpect(jsonPath("$.items[0].done").value(1))
			.andExpect(jsonPath("$.items[0].chapters").value(2));
		learners(admin, who + "&via=TRIAL").andExpect(jsonPath("$.total").value(0));
		learners(admin, "course=git&q=" + member.email()).andExpect(jsonPath("$.total").value(0));
	}

	@Test
	void givenLearnerScreens_thenOnlyWhoMayReadUsersOpensThem_andStaffAreNotListedForReading() throws Exception {
		AppUser admin = existingUser(SystemRole.OWNER);
		for (String path : List.of("/stats", "/learners")) {
			mvc.perform(get("/api/admin/courses" + path).with(signedInAs(existingUser()))).andExpect(status().isForbidden());
		}
		read(admin, "/chapters/1").andExpect(status().isOk());
		learners(admin, "q=" + admin.email()).andExpect(jsonPath("$.total").value(0));
		mvc.perform(get("/api/admin/courses/stats").with(signedInAs(admin)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$[?(@.course=='ewallet')].chapters").value(2))
			.andExpect(jsonPath("$[?(@.course=='git')].free").value(true));
	}

	// --- progress -------------------------------------------------------------------------------------------

	@Test
	void givenReadableChapter_whenMarkedDone_thenKeptPerMember_andLockedOneRefused() throws Exception {
		AppUser member = existingUser();
		done(member, 1, true).andExpect(status().isOk());
		done(member, 1, true).andExpect(status().isOk());
		done(member, 2, true).andExpect(status().isForbidden());

		read(member, "/chapters/1").andExpect(jsonPath("$.done").value(true));
		read(existingUser(), "/chapters/1").andExpect(jsonPath("$.done").value(false));

		done(member, 1, false).andExpect(status().isOk());
		read(member, "").andExpect(jsonPath("$.chapters[0].done").value(false));
		mvc.perform(put(COURSE + "/chapters/1/done").with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"done\":true}")).andExpect(status().isUnauthorized());
	}

	private ResultActions done(AppUser user, int number, boolean done) throws Exception {
		return mvc.perform(put(COURSE + "/chapters/" + number + "/done").with(signedInAs(user))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"done\":" + done + "}"));
	}

}
