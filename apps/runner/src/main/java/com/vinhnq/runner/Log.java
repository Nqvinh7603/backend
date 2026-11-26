package com.vinhnq.runner;

import java.time.Instant;

/** One JSON-ish line per event on stdout (docker logs); no logging framework to keep the runner tiny. */
final class Log {

	private Log() {
	}

	static void info(String message) {
		System.out.println(Instant.now() + " INFO  " + message);
	}

	static void warn(String message) {
		System.out.println(Instant.now() + " WARN  " + message);
	}

}
