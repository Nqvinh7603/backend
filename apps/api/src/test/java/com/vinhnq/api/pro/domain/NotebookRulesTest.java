package com.vinhnq.api.pro.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class NotebookRulesTest {

	private static final Map<String, Integer> PRICES = Map.of("java-core", 49000, "java-concurrency", 59000,
			"database", 49000, "spring", 59000, "system-design", 79000, "docker-devops", 39000, "automation-testing", 29000);

	private static Integer combo(List<String> owned) {
		return Notebook.comboPrice(199000, owned, PRICES::get);
	}

	@Test
	void comboGrantsAll_aSingleGrantsItself() {
		assertThat(Notebook.granted(Notebook.ALL)).hasSize(7).containsAll(PRICES.keySet());
		assertThat(Notebook.granted("spring")).containsExactly("spring");
		assertThat(Notebook.granted("kotlin")).isEmpty();
	}

	@Test
	void comboPrice_deductsOwned_neverBelowMinimum_nullWhenAllOwned() {
		assertThat(combo(List.of())).isEqualTo(199000);
		assertThat(combo(List.of("system-design"))).isEqualTo(120000);
		// Owning 197 000 worth leaves 2 000; owning more than the combo is worth floors at the minimum price.
		assertThat(combo(List.of("system-design", "spring", "java-concurrency"))).isEqualTo(2000);
		assertThat(combo(List.of("system-design", "spring", "java-concurrency", "database"))).isEqualTo(Plan.MIN_PRICE);
		assertThat(combo(Notebook.ids())).isNull();
	}

	@Test
	void plansMapToIds() {
		assertThat(Notebook.planFor("all")).contains("NB_ALL");
		assertThat(Notebook.planFor("docker-devops")).contains("NB_DOCKER_DEVOPS");
		assertThat(Notebook.planFor("automation-testing")).contains("NB_AUTOMATION");
		assertThat(Notebook.planFor("x")).isEmpty();
	}

}
