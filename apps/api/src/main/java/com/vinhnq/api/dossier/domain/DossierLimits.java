package com.vinhnq.api.dossier.domain;

import java.util.List;
import java.util.regex.Pattern;

/** Caps and field rules of a project dossier. The document itself is free-form JSON checked against these. */
public final class DossierLimits {

	/** Members without Pro keep one dossier. */
	public static final int FREE_DOSSIERS = 1;

	/** Pro members: same anti-abuse cap as boards. */
	public static final int PRO_DOSSIERS = 20;

	/** UTF-8 bytes of the stored {@code data} document. */
	public static final int MAX_BYTES = 64 * 1024;

	public static final int TITLE_MAX = 100;

	public static final int STACK_MAX = 30;

	public static final int STORY_FIELDS_MAX = 24;

	public static final int STORY_TEXT_MAX = 1000;

	public static final int ANSWERS_MAX = 1000;

	/** Pitch length the browser computed from the story; only shown on the list. */
	public static final int PITCH_WORDS_MAX = 5000;

	/** Technology code, as the web detector writes it ({@code spring-boot}, {@code kafka}). */
	public static final Pattern TECH_CODE = Pattern.compile("[a-z0-9][a-z0-9.+-]{0,39}");

	public static final int TECH_VERSION_MAX = 40;

	/** Question key {@code topic/slug}. */
	public static final Pattern QUESTION_KEY = Pattern.compile("[a-z0-9-]{1,60}/[a-z0-9-]{1,120}");

	/**
	 * The six story fields of the "Kể dự án" tab, each made of one or more boxes of {@code data.story}. A field counts as
	 * filled when any of its boxes has text.
	 */
	public static final List<List<String>> STORY_FIELDS = List.of(List.of("problem"), List.of("architecture"),
			List.of("mine", "team", "ai"), List.of("situation", "task", "action", "result"),
			List.of("users", "rps", "p99", "data", "measure"), List.of("hindsight"));

	public static int cap(boolean pro) {
		return pro ? PRO_DOSSIERS : FREE_DOSSIERS;
	}

	private DossierLimits() {
	}

}
