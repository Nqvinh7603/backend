package com.vinhnq.api;

import com.vinhnq.api.content.application.CdnPurger;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

/** Replaces Cloudflare with an in-memory recorder; can be disabled or told to fail to exercise outbox retries. */
@TestConfiguration(proxyBeanMethods = false)
public class FakeCdnConfiguration {

	@Bean
	@Primary
	FakeCdn fakeCdn() {
		return new FakeCdn();
	}

	public static final class FakeCdn implements CdnPurger {

		private final List<List<String>> calls = new CopyOnWriteArrayList<>();

		private final AtomicBoolean enabled = new AtomicBoolean(true);

		private final AtomicInteger failures = new AtomicInteger();

		public List<List<String>> calls() {
			return calls;
		}

		public List<String> purged() {
			return calls.stream().flatMap(List::stream).toList();
		}

		public void reset() {
			calls.clear();
			enabled.set(true);
			failures.set(0);
		}

		public void enabled(boolean value) {
			enabled.set(value);
		}

		public void failNext(int times) {
			failures.set(times);
		}

		@Override
		public boolean enabled() {
			return enabled.get();
		}

		@Override
		public void purge(List<String> urls) {
			if (failures.getAndUpdate(n -> Math.max(0, n - 1)) > 0) {
				throw new IllegalStateException("Cloudflare is down (fake)");
			}
			calls.add(List.copyOf(urls));
		}

	}

}
