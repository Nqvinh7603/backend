package com.vinhnq.api.activation.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.user.domain.AppUser;
import java.util.List;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** GET /api/go/discord: counts a Discord invite click (members and guests) and always redirects to the invite. */
class CommunityClickTest extends IntegrationTestSupport {

	static final String INVITE = "https://discord.gg/SxdnzMqgVD";

	static final String BROWSER = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 Safari/605.1.15";

	private static String randomIp() {
		ThreadLocalRandom random = ThreadLocalRandom.current();
		return "10." + random.nextInt(256) + "." + random.nextInt(256) + "." + random.nextInt(1, 255);
	}

	private static MockHttpServletRequestBuilder click(String from, String ip, String userAgent) {
		MockHttpServletRequestBuilder request = get("/api/go/discord").header("CF-Connecting-IP", ip)
			.header("User-Agent", userAgent);
		return from == null ? request : request.param("from", from);
	}

	private int guestRows(String detail) {
		return jdbc.queryForObject(
				"select count(*) from funnel_event where event = 'community_clicked' and user_id is null and detail = ?",
				Integer.class, detail);
	}

	/**
	 * Given a guest on the footer, when they click the Discord link twice, then one guest row is stored (no user, no
	 * address in the subject), and both clicks are redirected 302 to the invite without caching or cookies.
	 */
	@Test
	void givenGuest_whenClicking_thenCountedOnceAsAHash_andRedirectedToTheInvite() throws Exception {
		String ip = randomIp();
		int before = guestRows("footer");
		for (int i = 0; i < 2; i++) {
			MvcResult result = mvc.perform(click("footer", ip, BROWSER))
				.andExpect(status().isFound())
				.andExpect(header().string("Location", INVITE))
				.andExpect(header().string("Cache-Control", "no-store"))
				.andReturn();
			assertThat(result.getResponse().getHeaders("Set-Cookie")).isEmpty();
		}
		assertThat(guestRows("footer")).isEqualTo(before + 1);
		List<String> subjects = jdbc.queryForList(
				"select subject from funnel_event where event = 'community_clicked' and user_id is null", String.class);
		assertThat(subjects).allMatch(s -> s.startsWith("a:") && !s.contains(ip));
	}

	/** Given a signed-in member, when they click on /pro, then the row carries their user id (once per day). */
	@Test
	void givenMember_whenClicking_thenCountedWithTheirUserId() throws Exception {
		AppUser member = existingUser();
		for (int i = 0; i < 2; i++) {
			mvc.perform(click("pro", randomIp(), BROWSER).with(signedInAs(member)))
				.andExpect(status().isFound())
				.andExpect(header().string("Location", INVITE));
		}
		assertThat(jdbc.queryForList(
				"select detail from funnel_event where event = 'community_clicked' and user_id = ?", String.class,
				member.id())).containsExactly("pro");
	}

	/** Given the floating button, the sidebar entry and the mentor page, when clicked, then each is stored under its own surface. */
	@Test
	void givenFabSidebarAndMentorPage_whenClicking_thenStoredUnderTheirSurface() throws Exception {
		AppUser member = existingUser();
		for (String from : List.of("fab", "sidebar", "mentor")) {
			mvc.perform(click(from, randomIp(), BROWSER).with(signedInAs(member)))
				.andExpect(status().isFound())
				.andExpect(header().string("Location", INVITE));
		}
		assertThat(jdbc.queryForList(
				"select detail from funnel_event where event = 'community_clicked' and user_id = ?", String.class,
				member.id())).containsExactlyInAnyOrder("fab", "sidebar", "mentor");
	}

	/** Given a missing or made-up surface, when clicked, then it is stored as other (never the raw value). */
	@Test
	void givenUnknownFrom_whenClicking_thenStoredAsOther() throws Exception {
		AppUser member = existingUser();
		mvc.perform(click("evil'); drop table x;--", randomIp(), BROWSER).with(signedInAs(member)))
			.andExpect(status().isFound());
		mvc.perform(click(null, randomIp(), BROWSER).with(signedInAs(member))).andExpect(status().isFound());
		assertThat(jdbc.queryForList(
				"select detail from funnel_event where event = 'community_clicked' and user_id = ?", String.class,
				member.id())).containsExactly("other");
	}

	/** Given a crawler or an HTTP library, when it follows the link, then nothing is counted but it is redirected. */
	@Test
	void givenBotUserAgent_whenClicking_thenNotCounted_butRedirected() throws Exception {
		int before = guestRows("home");
		for (String agent : List.of("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
				"curl/8.4.0", "facebookexternalhit/1.1", "")) {
			mvc.perform(click("home", randomIp(), agent))
				.andExpect(status().isFound())
				.andExpect(header().string("Location", INVITE));
		}
		assertThat(guestRows("home")).isEqualTo(before);
	}

	/**
	 * Given one address rotating its user agent, when it clicks more than the daily cap (20), then only 20 rows are
	 * stored for that address while every click is still redirected; another address is still counted.
	 */
	@Test
	void givenOneAddress_whenClickingPastTheDailyCap_thenRateLimited() throws Exception {
		String ip = randomIp();
		int before = guestRows("home");
		for (int i = 0; i < 25; i++) {
			mvc.perform(click("home", ip, BROWSER + " r/" + i)).andExpect(status().isFound());
		}
		assertThat(guestRows("home")).isEqualTo(before + 20);
		mvc.perform(click("home", randomIp(), BROWSER)).andExpect(status().isFound());
		assertThat(guestRows("home")).isEqualTo(before + 21);
	}

}
