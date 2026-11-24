package com.vinhnq.api.auth.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.auth.domain.SignInResult.Reason;
import com.vinhnq.api.auth.domain.SignInResult;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.GoogleProfile;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

/** One user per email: Google and password logins for the same verified email meet in one account. */
class AccountLinkingTest extends IntegrationTestSupport {

	@Autowired
	SignInService signIn;

	@Test
	void givenVerifiedPasswordAccount_whenGoogleLoginWithSameVerifiedEmail_thenSameUserGetsGoogleSub()
			throws Exception {
		String email = uniqueEmail();
		AppUser passwordUser = verifiedPasswordUser(email);
		GoogleProfile google = google(email.toUpperCase());

		SignInResult result = signIn.signIn(google, null);

		AppUser linked = ((SignInResult.SignedIn) result).user();
		assertThat(linked.id()).isEqualTo(passwordUser.id());
		assertThat(linked.googleSub()).isEqualTo(google.sub());
		assertThat(linked.hasPassword()).isTrue();
	}

	@Test
	void givenUnverifiedPasswordAccount_whenGoogleProvesTheEmail_thenLinkedAndUnverifiedPasswordDiscarded()
			throws Exception {
		String email = uniqueEmail();
		register(email);
		long userId = users.findByEmail(email).orElseThrow().id();

		AppUser linked = ((SignInResult.SignedIn) signIn.signIn(google(email), null)).user();

		assertThat(linked.id()).isEqualTo(userId);
		assertThat(linked.hasPassword()).isFalse();
	}

	@Test
	void givenAccountWithEmail_whenGoogleEmailUnverified_thenRejectedAsConflict() throws Exception {
		String email = uniqueEmail();
		verifiedPasswordUser(email);
		GoogleProfile unverified = new GoogleProfile(UUID.randomUUID().toString(), email, "X", null, false);

		assertThat(((SignInResult.Rejected) signIn.signIn(unverified, null)).reason())
			.isEqualTo(Reason.ACCOUNT_CONFLICT);
	}

	@Test
	void givenEmailAlreadyLinkedToAnotherGoogleAccount_whenDifferentGoogleSubSameEmail_thenConflict() {
		AppUser first = existingUser();

		SignInResult result = signIn.signIn(google(first.email()), null);

		assertThat(((SignInResult.Rejected) result).reason()).isEqualTo(Reason.ACCOUNT_CONFLICT);
	}

	private void register(String email) throws Exception {
		mvc.perform(post("/api/auth/register").with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"email\":\"" + email + "\",\"password\":\"correct horse battery\",\"name\":\"P\"}"))
			.andExpect(status().isAccepted());
	}

	private AppUser verifiedPasswordUser(String email) throws Exception {
		register(email);
		String token = tokenIn(lastMailTo(email), "http://localhost:3000/api/auth/verify?token=");
		mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/auth/verify")
			.param("token", token)).andExpect(status().isFound());
		return users.findByEmail(email).orElseThrow();
	}

}
