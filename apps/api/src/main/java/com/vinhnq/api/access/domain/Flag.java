package com.vinhnq.api.access.domain;

import java.util.Arrays;
import java.util.EnumSet;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

/**
 * The catalogue of unreleased features. Code checks a flag (it cannot check one that does not exist), so flags are
 * defined here and only their audience lives in the {@code feature_flag} table (seeded by Flyway V56; a test keeps
 * both equal).
 * <p>
 * {@code launchAudience}: who gets it on launch. {@code envProperty}: the old launch switch; when it is {@code true}
 * the flag is pinned to {@code launchAudience} and the table is ignored (docs/access-control.md explains why).
 * {@code previewWhileImpersonating}: the owner acting as a member keeps the feature, to see the member's view of it.
 * {@code audiences}: the audiences that make sense for the feature.
 */
public enum Flag {

	/** "Review an AI-written PR": the API needs a session, so its launch audience is MEMBER. */
	REVIEW_PR("review_pr", "reviewPr", Audience.MEMBER, "app.review-pr.public", false, EnumSet.allOf(Audience.class)),

	/** "Incident labs" (simulated production incidents); tiers are checked inside the feature. */
	INCIDENT_LABS("incident_labs", "incidentLabs", Audience.MEMBER, "app.incident-labs.public", false,
			EnumSet.allOf(Audience.class)),

	/** "Sổ tay" notebooks sold one by one (not in Pro / Max): the catalog is public once launched. */
	NOTEBOOK("notebook", "notebook", Audience.EVERYONE, "app.notebook.public", false, EnumSet.allOf(Audience.class)),

	/** Java backend level test: guests see its intro once launched. */
	LEVEL_TEST("level_test", "levelTest", Audience.EVERYONE, "app.level-test.public", true,
			EnumSet.allOf(Audience.class)),

	/** "Phỏng vấn thử với AI chấm": paid Claude grading; the owner launches it once ANTHROPIC_API_KEY is set. */
	AI_INTERVIEW("ai_interview", "aiInterview", Audience.MEMBER, null, false, EnumSet.allOf(Audience.class)),

	/** "Đấu nhanh 1v1": real-time quiz duel between two members (WebSocket); the owner tests it first. */
	QUIZ_DUEL("quiz_duel", "quizDuel", Audience.MEMBER, null, false, EnumSet.allOf(Audience.class)),

	/** "Hỏi Otto": chat in Otto's panel (Claude Haiku 5.5); guests see a sign-in prompt, quotas by tier inside. */
	ASK_OTTO("ask_otto", "askOtto", Audience.EVERYONE, null, false, EnumSet.allOf(Audience.class)),

	/** "AWS lab": AWS CLI / Terraform tasks graded on aws-emulator; lab 1 free, the rest Pro (checked inside). */
	AWS_LABS("aws_labs", "awsLabs", Audience.MEMBER, null, false, EnumSet.allOf(Audience.class)),

	/** "Vườn linh thú": the pet garden on top of card reviews; its state lives in the synced progress document. */
	PET_GARDEN("pet_garden", "petGarden", Audience.MEMBER, null, false, EnumSet.allOf(Audience.class)),

	/** Courses (the e-wallet course): landing page, reader and purchase; the outline is public once launched. */
	COURSE("course", "course", Audience.EVERYONE, null, false,
			EnumSet.of(Audience.OFF, Audience.OWNER, Audience.STAFF, Audience.EVERYONE)),

	/**
	 * Pro Max plans. Two states only: STAFF (staff with the Pro bypass preview it, nobody can buy it) and EVERYONE (on
	 * sale; the first launch opens the launch offer).
	 */
	PRO_MAX("pro_max", "proMax", Audience.EVERYONE, null, false, EnumSet.of(Audience.STAFF, Audience.EVERYONE));

	private final String key;

	private final String clientKey;

	private final Audience launchAudience;

	private final String envProperty;

	private final boolean previewWhileImpersonating;

	private final Set<Audience> audiences;

	Flag(String key, String clientKey, Audience launchAudience, String envProperty, boolean previewWhileImpersonating,
			Set<Audience> audiences) {
		this.key = key;
		this.clientKey = clientKey;
		this.launchAudience = launchAudience;
		this.envProperty = envProperty;
		this.previewWhileImpersonating = previewWhileImpersonating;
		this.audiences = Set.copyOf(audiences);
	}

	/** Key in the database and the admin API. */
	public String key() {
		return key;
	}

	/** Name in the JSON the web reads ({@code features.reviewPr}). */
	public String clientKey() {
		return clientKey;
	}

	public Audience launchAudience() {
		return launchAudience;
	}

	public Optional<String> envProperty() {
		return Optional.ofNullable(envProperty);
	}

	/** The env variable behind {@link #envProperty()} ({@code app.review-pr.public} → {@code REVIEW_PR_PUBLIC}). */
	public Optional<String> envVariable() {
		return envProperty().map(p -> p.replaceFirst("^app\\.", "").replaceAll("[-.]", "_").toUpperCase(Locale.ROOT));
	}

	public boolean previewWhileImpersonating() {
		return previewWhileImpersonating;
	}

	public Set<Audience> audiences() {
		return audiences;
	}

	public boolean allows(Audience audience) {
		return audiences.contains(audience);
	}

	public static Optional<Flag> fromKey(String key) {
		return Arrays.stream(values()).filter(f -> f.key.equals(key)).findFirst();
	}

}
