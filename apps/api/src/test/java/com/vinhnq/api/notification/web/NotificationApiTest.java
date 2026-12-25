package com.vinhnq.api.notification.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.mail.application.MailService;
import com.vinhnq.api.mail.domain.MailKinds;
import com.vinhnq.api.mail.domain.MailMessage;
import com.vinhnq.api.notification.application.NotificationService;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * <pre>
 * What happens                      Who hears
 * mail about plan / news / study    the member it was sent to (news and study: unless switched off)
 * sign-in or password mail          nobody
 * mail to the admin address         the owner
 * reply in an exchange              everyone else with a visible comment in it
 * any new comment                   the owner
 * </pre>
 */
class NotificationApiTest extends IntegrationTestSupport {

	private static final String PATH = "/api/me/notifications";

	@Autowired
	MailService mail;

	@Autowired
	NotificationService notifications;

	@Autowired
	TransactionTemplate tx;

	@Value("${app.base-url}")
	String baseUrl;

	/** The welcome mail rings too, when another test left it switched on. */
	private AppUser memberWithEmptyBell() {
		AppUser member = existingUser();
		deliverMail();
		awaitEvents();
		jdbc.update("delete from notification where user_id = ?", member.id());
		return member;
	}

	private ResultActions call(AppUser user, MockHttpServletRequestBuilder request) throws Exception {
		return mvc.perform(request.with(signedInAs(user)).with(xsrf()));
	}

	private ResultActions list(AppUser user) throws Exception {
		return call(user, get(PATH)).andExpect(status().isOk());
	}

	private void send(AppUser user, String kind, String subject) {
		tx.executeWithoutResult(s -> mail.enqueue(new MailMessage(kind, user.email(), subject, "<p>x</p>",
				"Hi\n\nOpen:\n" + baseUrl + "/me/pro/\n\n--\n" + baseUrl + "/")));
		deliverMail();
		awaitEvents();
	}

	private void sendNews(AppUser user, String subject) {
		tx.executeWithoutResult(s -> mail.enqueueMarketing(user.id(), MailKinds.ANNOUNCEMENT, null, java.time.Instant.now(),
				new MailMessage(MailKinds.ANNOUNCEMENT, user.email(), subject, "<p>x</p>", "Hi\n", "https://example.com/u")));
		deliverMail();
		awaitEvents();
	}

	private long comment(AppUser author, String target, Long parentId, String body) throws Exception {
		String response = call(author, post("/api/comments").contentType(MediaType.APPLICATION_JSON)
			.content("{\"target\":\"" + target + "\"" + (parentId == null ? "" : ",\"parentId\":" + parentId)
					+ ",\"body\":\"" + body + "\"}")).andExpect(status().is2xxSuccessful()).andReturn().getResponse().getContentAsString();
		jdbc.update("update comment set created_at = created_at - interval '1 minute' where author_id = ?", author.id());
		awaitEvents();
		return ((Number) JsonPath.read(response, "$.id")).longValue();
	}

	private static String question() {
		return "question:kb-test-" + UUID.randomUUID().toString().substring(0, 8);
	}

	@Test
	void givenGuest_then401() throws Exception {
		mvc.perform(get(PATH)).andExpect(status().isUnauthorized());
	}

	@Test
	void givenPlanMail_whenDelivered_thenTheBellHasItOnce_withTheMailsLink() throws Exception {
		AppUser member = memberWithEmptyBell();
		send(member, MailKinds.PRO_GRANTED, "Pro is on");
		deliverMail();
		awaitEvents();

		list(member).andExpect(jsonPath("$.items.length()").value(1))
			.andExpect(jsonPath("$.items[0].title").value("Pro is on"))
			.andExpect(jsonPath("$.items[0].category").value("account"))
			.andExpect(jsonPath("$.items[0].href").value("/me/pro/"))
			.andExpect(jsonPath("$.items[0].read").value(false))
			.andExpect(jsonPath("$.unread").value(1));
	}

	@Test
	void givenManyMailsInOneRun_thenEveryOneRings_withoutUsingUpTheConnections() throws Exception {
		AppUser member = memberWithEmptyBell();
		tx.executeWithoutResult(s -> {
			for (int i = 0; i < 60; i++) {
				mail.enqueue(new MailMessage(MailKinds.PRO_GRANTED, member.email(), "Mail " + i, "<p>x</p>", "Hi\n"));
			}
		});
		deliverMail();
		awaitEvents();

		list(member).andExpect(jsonPath("$.unread").value(60));
	}

	@Test
	void givenPasswordMail_thenNoNotification() throws Exception {
		AppUser member = memberWithEmptyBell();
		send(member, MailKinds.RESET_PASSWORD, "Reset");

		list(member).andExpect(jsonPath("$.items.length()").value(0));
	}

	@Test
	void givenNewsSwitchedOff_thenNewsIsLeftOut_butPlanMailStillRings() throws Exception {
		AppUser member = memberWithEmptyBell();
		call(member, get(PATH + "/settings")).andExpect(jsonPath("$[?(@.category == 'news')].on").value(true));
		call(member, put(PATH + "/settings/news").contentType(MediaType.APPLICATION_JSON).content("{\"on\":false}"))
			.andExpect(status().isNoContent());
		call(member, get(PATH + "/settings")).andExpect(jsonPath("$[?(@.category == 'news')].on").value(false));

		sendNews(member, "News");
		send(member, MailKinds.PRO_GRANTED, "Pro is on");

		list(member).andExpect(jsonPath("$.items.length()").value(1)).andExpect(jsonPath("$.items[0].title").value("Pro is on"));
		call(member, put(PATH + "/settings/account").contentType(MediaType.APPLICATION_JSON).content("{\"on\":false}"))
			.andExpect(status().isBadRequest());
	}

	@Test
	void givenNewsOn_thenItRings() throws Exception {
		AppUser member = memberWithEmptyBell();
		sendNews(member, "News");

		list(member).andExpect(jsonPath("$.items[0].category").value("news")).andExpect(jsonPath("$.items[0].href").doesNotExist());
	}

	@Test
	void givenAReply_thenTheOthersInTheExchangeHear_notTheAuthor_andNotOnceItIsDeleted() throws Exception {
		AppUser asker = memberWithEmptyBell();
		AppUser second = memberWithEmptyBell();
		AppUser third = memberWithEmptyBell();
		String target = question();
		long top = comment(asker, target, null, "First question");
		comment(second, target, top, "An answer");
		long last = comment(third, target, top, "Another answer");

		list(asker).andExpect(jsonPath("$.items.length()").value(2))
			.andExpect(jsonPath("$.items[0].category").value("community"))
			.andExpect(jsonPath("$.items[0].body").value("Another answer"))
			.andExpect(jsonPath("$.items[0].href").value("/interview/" + target.substring(9).replaceFirst("kb-", "kb/")
					+ "/#comment-" + last));
		list(second).andExpect(jsonPath("$.items.length()").value(1));
		list(third).andExpect(jsonPath("$.items.length()").value(0));

		call(third, delete("/api/comments/" + last)).andExpect(status().is2xxSuccessful());

		list(asker).andExpect(jsonPath("$.items.length()").value(1)).andExpect(jsonPath("$.unread").value(1));
	}

	@Test
	void givenANewComment_thenTheOwnerHears() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		long id = comment(existingUser(), question(), null, "Hello");

		assertThat(jdbc.queryForObject("select count(*) from notification where user_id = ? and category = 'STAFF' and comment_id = ?",
				Integer.class, owner.id(), id))
			.isEqualTo(1);
	}

	@Test
	void givenSeveral_whenReadAndDeleted_thenOnlyTheMembersOwnChange() throws Exception {
		AppUser member = memberWithEmptyBell();
		AppUser other = existingUser();
		for (int i = 1; i <= 22; i++) {
			jdbc.update("insert into notification (user_id, category, kind, title, source_key, created_at) values (?, 'NEWS', 'x', ?, ?, now())",
					member.id(), "N" + i, "test:" + i);
		}
		String page = list(member).andExpect(jsonPath("$.items.length()").value(20))
			.andExpect(jsonPath("$.items[0].title").value("N22"))
			.andExpect(jsonPath("$.unread").value(22))
			.andReturn().getResponse().getContentAsString();
		long newest = ((Number) JsonPath.read(page, "$.items[0].id")).longValue();
		long next = ((Number) JsonPath.read(page, "$.next")).longValue();
		call(member, get(PATH).param("before", "" + next)).andExpect(jsonPath("$.items.length()").value(2))
			.andExpect(jsonPath("$.next").doesNotExist());

		call(other, post(PATH + "/" + newest + "/read")).andExpect(status().isNoContent());
		call(other, delete(PATH + "/" + newest)).andExpect(status().isNoContent());
		call(member, get(PATH + "/unread")).andExpect(jsonPath("$.unread").value(22));

		call(member, post(PATH + "/" + newest + "/read")).andExpect(status().isNoContent());
		call(member, get(PATH).param("unread", "true")).andExpect(jsonPath("$.items[0].title").value("N21"));
		call(member, post(PATH + "/read").param("upTo", "" + (newest - 2))).andExpect(status().isNoContent());
		call(member, get(PATH + "/unread")).andExpect(jsonPath("$.unread").value(1));
		call(member, delete(PATH + "/" + (newest - 1))).andExpect(status().isNoContent());
		list(member).andExpect(jsonPath("$.unread").value(0));
	}

	@Test
	void givenOldOnes_whenPurged_thenOnlyThoseOver90DaysGo() {
		AppUser member = memberWithEmptyBell();
		for (int days : new int[] { 89, 91 }) {
			jdbc.update("insert into notification (user_id, category, kind, title, source_key, created_at) values (?, 'NEWS', 'x', 'N', ?, now() - make_interval(days => ?))",
					member.id(), "test:" + days, days);
		}

		notifications.purge();

		assertThat(jdbc.queryForObject("select source_key from notification where user_id = ?", String.class, member.id()))
			.isEqualTo("test:89");
	}

}
