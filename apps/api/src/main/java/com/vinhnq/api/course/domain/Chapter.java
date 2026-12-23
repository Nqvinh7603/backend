package com.vinhnq.api.course.domain;

import java.util.List;
import java.util.Map;

/** One chapter with its text ({@link Info} is what may be shown to someone who has not bought the course). */
public record Chapter(Info info, String body, Map<String, String> diagrams) {

	/** Never holds the text: safe in the public outline. */
	public record Info(int number, String title, String summary, String duration, boolean free, boolean published,
			List<CourseFile> files) {

		public Info {
			files = List.copyOf(files);
		}

	}

	public Chapter {
		diagrams = Map.copyOf(diagrams);
	}

	/** Never the text: records end up in log lines and assertion messages. */
	@Override
	public String toString() {
		return "Chapter[" + info.number() + ", " + body.length() + " chars]";
	}

}
