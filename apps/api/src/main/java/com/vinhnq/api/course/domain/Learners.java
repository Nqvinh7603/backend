package com.vinhnq.api.course.domain;

import java.time.Instant;

/** Who joined a course, for the admin screen. Staff are never counted. */
public final class Learners {

	private Learners() {
	}

	/** How a member got in when they joined ({@code course_enrollment.via}). TRIAL: opened the free chapter of a paid course. */
	public enum Via {

		FREE, BOUGHT, MAX, TRIAL, STAFF

	}

	/** {@code joined}: everyone but trials. {@code started}: finished a chapter. {@code finished}: every published one. */
	public record Stats(String course, String title, boolean free, int chapters, int joined, int joined7d, int bought, int max,
			int trial, int started, int finished) {
	}

	/** {@code lastChapter} / {@code lastReadAt} null: has not opened a chapter since joining. */
	public record Row(long userId, String name, String email, String course, Via via, Instant joinedAt, int done, int chapters,
			Integer lastChapter, Instant lastReadAt) {
	}

}
