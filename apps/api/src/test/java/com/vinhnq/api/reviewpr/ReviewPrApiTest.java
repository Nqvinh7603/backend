package com.vinhnq.api.reviewpr;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.reviewpr.application.ReviewPrCatalog;
import com.vinhnq.api.reviewpr.domain.ReviewExercise;
import com.vinhnq.api.user.domain.AppUser;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

/**
 * Review PR through the real security chain and Postgres. Gate: only the owner (REVIEW_PR_PUBLIC is false in tests);
 * everyone else gets 404 (guests 401). The answer key never appears before a submit.
 */
class ReviewPrApiTest extends IntegrationTestSupport {

	@Autowired
	ReviewPrCatalog catalog;

	@Test
	void givenOwner_whenListAndDetailOpened_thenEveryExerciseAndADiffWithoutTheAnswerKey() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		ReviewExercise first = catalog.all().getFirst();

		mvc.perform(get("/api/review-pr").with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.items.length()").value(catalog.all().size()))
			.andExpect(jsonPath("$.items[0].slug").value(first.slug()))
			.andExpect(jsonPath("$.items[0].attempts").value(0));

		String body = mvc.perform(get("/api/review-pr/" + first.slug()).with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.files[0].lines[0].kind").exists())
			.andExpect(jsonPath("$.pr.body.vi").isNotEmpty())
			.andReturn()
			.getResponse()
			.getContentAsString();
		assertThat(body).doesNotContain("\"issues\"", "explanation", "\"fix\"", "categories", "severity",
				"seniorReview", "//#", "##");
		for (ReviewExercise.PlantedIssue issue : first.issues()) {
			assertThat(body).doesNotContain(issue.id(), issue.title().vi(), issue.title().en());
		}
	}

	@Test
	void givenMemberProOrAdmin_whenTheyOpenAnything_then404AsIfItDidNotExist() throws Exception {
		AppUser member = existingUser();
		AppUser pro = existingUser();
		jdbc.update("insert into entitlement (user_id, source, note) values (?, 'MANUAL', 'test')", pro.id());
		AppUser admin = existingUser(SystemRole.ADMIN);
		String slug = catalog.all().getFirst().slug();

		for (AppUser user : List.of(member, pro, admin)) {
			mvc.perform(get("/api/review-pr").with(signedInAs(user))).andExpect(status().isNotFound());
			mvc.perform(get("/api/review-pr/" + slug).with(signedInAs(user))).andExpect(status().isNotFound());
			mvc.perform(post("/api/review-pr/" + slug + "/submissions").with(signedInAs(user))
				.with(xsrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"marks\":[]}")).andExpect(status().isNotFound());
			mvc.perform(get("/api/auth/session").with(signedInAs(user)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.reviewPr").value(false));
			mvc.perform(get("/api/me").with(signedInAs(user))).andExpect(jsonPath("$.features.reviewPr").value(false));
		}
		mvc.perform(get("/api/review-pr")).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/review-pr/" + slug)).andExpect(status().isUnauthorized());
		assertThat(jdbc.queryForObject("select count(*) from review_pr_attempt where user_id in (?, ?, ?)",
				Integer.class, member.id(), pro.id(), admin.id())).isZero();
	}

	@Test
	void givenOwner_whenSessionAndMeAsked_thenTheFeatureFlagIsOn() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);

		mvc.perform(get("/api/auth/session").with(signedInAs(owner))).andExpect(jsonPath("$.reviewPr").value(true));
		mvc.perform(get("/api/me").with(signedInAs(owner))).andExpect(jsonPath("$.features.reviewPr").value(true));
	}

	@Test
	void givenOwnerFindsEveryIssue_whenSubmitted_thenScore100AnswerKeyReturnedAndProgressSaved() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		ReviewExercise exercise = catalog.all().get(3);
		List<String> marks = new ArrayList<>();
		for (ReviewExercise.PlantedIssue issue : exercise.issues()) {
			ReviewExercise.Location at = issue.locations().getFirst();
			marks.add("{\"file\":\"%s\",\"from\":%d,\"to\":%d,\"category\":\"%s\",\"note\":\"x\"}".formatted(at.file(),
					at.from(), at.to(), issue.category().name().toLowerCase()));
		}

		mvc.perform(submit(owner, exercise.slug(),
				"{\"decision\":\"REQUEST_CHANGES\",\"summary\":\"Blocking.\",\"marks\":[" + String.join(",", marks)
						+ "]}"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.score").value(100))
			.andExpect(jsonPath("$.decision").value("REQUEST_CHANGES"))
			.andExpect(jsonPath("$.decisionPenalty").value(0))
			.andExpect(jsonPath("$.seniorReview.vi").isNotEmpty())
			.andExpect(jsonPath("$.seniorReview.en").isNotEmpty())
			.andExpect(jsonPath("$.issues[0].severity").isNotEmpty())
			.andExpect(jsonPath("$.found").value(exercise.issues().size()))
			.andExpect(jsonPath("$.issues[0].status").value("FOUND"))
			.andExpect(jsonPath("$.issues[0].explanation.vi").isNotEmpty())
			.andExpect(jsonPath("$.issues[0].fix").isNotEmpty())
			.andExpect(jsonPath("$.issues[0].related[0].ref").isNotEmpty())
			.andExpect(jsonPath("$.attempts").value(1))
			.andExpect(jsonPath("$.best").value(100));

		// A worse second attempt keeps the best score. Its false alarm on a line people often suspect says why it is fine.
		ReviewExercise.Cleared fine = exercise.cleared().getFirst();
		ReviewExercise.Location suspect = fine.locations().getFirst();
		mvc.perform(submit(owner, exercise.slug(),
				"{\"marks\":[{\"file\":\"%s\",\"from\":%d,\"to\":%d,\"category\":\"BUG\"}]}".formatted(suspect.file(),
						suspect.from(), suspect.from())))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.score").value(0))
			.andExpect(jsonPath("$.marks[0].verdict").value("FALSE_POSITIVE"))
			.andExpect(jsonPath("$.marks[0].why.vi").value(fine.why().vi()))
			.andExpect(jsonPath("$.marks[0].why.en").value(fine.why().en()))
			.andExpect(jsonPath("$.missed").value(exercise.issues().size()))
			.andExpect(jsonPath("$.attempts").value(2))
			.andExpect(jsonPath("$.best").value(100));

		mvc.perform(get("/api/review-pr").with(signedInAs(owner)))
			.andExpect(jsonPath("$.items[3].attempts").value(2))
			.andExpect(jsonPath("$.items[3].best").value(100))
			.andExpect(jsonPath("$.items[3].lastAt").isNotEmpty());
		assertThat(jdbc.queryForList("select score from review_pr_attempt where user_id = ? order by id",
				Integer.class, owner.id())).containsExactly(100, 0);
	}

	@Test
	void givenMalformedOrTooWideMarks_whenSubmitted_then400AndNothingSaved() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		ReviewExercise exercise = catalog.all().getFirst();
		String file = exercise.files().getFirst().path();

		mvc.perform(submit(owner, exercise.slug(),
				"{\"marks\":[{\"file\":\"Nope.java\",\"from\":1,\"to\":1,\"category\":\"BUG\"}]}"))
			.andExpect(status().isBadRequest());
		mvc.perform(submit(owner, exercise.slug(),
				"{\"marks\":[{\"file\":\"" + file + "\",\"from\":9999,\"to\":9999,\"category\":\"BUG\"}]}"))
			.andExpect(status().isBadRequest());
		mvc.perform(submit(owner, exercise.slug(),
				"{\"marks\":[{\"file\":\"" + file + "\",\"from\":1,\"to\":1,\"category\":\"STYLE\"}]}"))
			.andExpect(status().isBadRequest());
		mvc.perform(submit(owner, exercise.slug(),
				"{\"marks\":[{\"file\":\"" + file + "\",\"from\":1,\"to\":6,\"category\":\"BUG\"}]}"))
			.andExpect(status().isBadRequest());
		mvc.perform(submit(owner, exercise.slug(), "{\"decision\":\"MERGE\",\"marks\":[]}"))
			.andExpect(status().isBadRequest());
		mvc.perform(submit(owner, exercise.slug(), "{\"summary\":\"" + "x".repeat(2001) + "\",\"marks\":[]}"))
			.andExpect(status().isBadRequest());
		mvc.perform(submit(owner, "no-such-pr", "{\"marks\":[]}")).andExpect(status().isNotFound());
		assertThat(jdbc.queryForObject("select count(*) from review_pr_attempt where user_id = ?", Integer.class,
				owner.id())).isZero();
	}

	// --- plan check (flag opened to members; Free 1 trial exercise, Pro 3, staff all) ---------------------------------

	@Test
	void givenFreeMember_whenFirstExerciseSubmitted_thenTrialSpent_secondExerciseLocked_firstStaysOpen() throws Exception {
		setFlag("review_pr", "MEMBER");
		AppUser member = existingUser();
		ReviewExercise first = catalog.all().get(0);
		ReviewExercise second = catalog.all().get(1);

		mvc.perform(get("/api/review-pr").with(signedInAs(member))).andExpect(status().isOk());
		mvc.perform(get("/api/review-pr/" + first.slug()).with(signedInAs(member))).andExpect(status().isOk());
		mvc.perform(submit(member, first.slug(), "{\"marks\":[]}")).andExpect(status().isOk());

		mvc.perform(get("/api/review-pr/" + second.slug()).with(signedInAs(member)))
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("max_required"));
		String locked = mvc.perform(submit(member, second.slug(), "{\"marks\":[]}"))
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("max_required"))
			.andReturn()
			.getResponse()
			.getContentAsString();
		assertThat(locked).doesNotContain("seniorReview", "\"issues\"", "explanation");

		// Reopening (and resubmitting) the started exercise spends nothing.
		mvc.perform(get("/api/review-pr/" + first.slug()).with(signedInAs(member))).andExpect(status().isOk());
		mvc.perform(submit(member, first.slug(), "{\"marks\":[]}"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.attempts").value(2));
		assertThat(jdbc.queryForObject("select count(*) from review_pr_attempt where user_id = ?", Integer.class,
				member.id())).isEqualTo(2);
	}

	@Test
	void givenFreeMember_whenSubmitIsMalformed_thenNoTrialIsSpent() throws Exception {
		setFlag("review_pr", "MEMBER");
		AppUser member = existingUser();
		ReviewExercise first = catalog.all().get(0);

		mvc.perform(submit(member, first.slug(),
				"{\"marks\":[{\"file\":\"Nope.java\",\"from\":1,\"to\":1,\"category\":\"BUG\"}]}"))
			.andExpect(status().isBadRequest());
		mvc.perform(get("/api/review-pr/" + catalog.all().get(1).slug()).with(signedInAs(member)))
			.andExpect(status().isOk());
	}

	@Test
	void givenProMember_whenThreeExercisesSubmitted_thenTheFourthIsLocked() throws Exception {
		setFlag("review_pr", "MEMBER");
		AppUser pro = existingUser();
		jdbc.update("insert into entitlement (user_id, source, note) values (?, 'MANUAL', 'test')", pro.id());

		for (int i = 0; i < 3; i++) {
			mvc.perform(submit(pro, catalog.all().get(i).slug(), "{\"marks\":[]}")).andExpect(status().isOk());
		}
		mvc.perform(get("/api/review-pr/" + catalog.all().get(3).slug()).with(signedInAs(pro)))
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("max_required"));
		mvc.perform(submit(pro, catalog.all().get(3).slug(), "{\"marks\":[]}")).andExpect(status().isForbidden());
		mvc.perform(get("/api/review-pr/" + catalog.all().get(2).slug()).with(signedInAs(pro))).andExpect(status().isOk());
	}

	@Test
	void givenStaff_whenEveryExerciseSubmitted_thenNoneIsLocked() throws Exception {
		setFlag("review_pr", "MEMBER");
		AppUser admin = existingUser(SystemRole.ADMIN);

		for (ReviewExercise exercise : catalog.all()) {
			mvc.perform(get("/api/review-pr/" + exercise.slug()).with(signedInAs(admin))).andExpect(status().isOk());
			mvc.perform(submit(admin, exercise.slug(), "{\"marks\":[]}")).andExpect(status().isOk());
		}
	}

	private static org.springframework.test.web.servlet.RequestBuilder submit(AppUser user, String slug, String json) {
		return post("/api/review-pr/" + slug + "/submissions").with(signedInAs(user))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json);
	}

}
