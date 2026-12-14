package com.vinhnq.api.pro.domain;

import java.util.Arrays;
import java.util.List;
import java.util.Optional;

/**
 * A "Sổ tay" (concise theory notebook), sold one by one as a lifetime purchase and never part of Pro or Max. Its price
 * is the pro_plan row {@link #planCode} ({@code pro_plan.notebook = id}); {@link #ALL_PLAN} sells all of them at once.
 */
public enum Notebook {

	JAVA_CORE("java-core", "NB_JAVA_CORE"),
	JAVA_CONCURRENCY("java-concurrency", "NB_CONCURRENCY"),
	DATABASE("database", "NB_DATABASE"),
	SPRING("spring", "NB_SPRING"),
	SYSTEM_DESIGN("system-design", "NB_SYSTEM_DESIGN"),
	DOCKER_DEVOPS("docker-devops", "NB_DOCKER_DEVOPS"),
	AUTOMATION_TESTING("automation-testing", "NB_AUTOMATION");

	/** {@code pro_plan.notebook} of the combo plan, and the id the web uses for it. */
	public static final String ALL = "all";

	public static final String ALL_PLAN = "NB_ALL";

	private final String id;

	private final String planCode;

	Notebook(String id, String planCode) {
		this.id = id;
		this.planCode = planCode;
	}

	public String id() {
		return id;
	}

	public String planCode() {
		return planCode;
	}

	public static List<String> ids() {
		return Arrays.stream(values()).map(Notebook::id).toList();
	}

	public static Optional<Notebook> byId(String id) {
		return Arrays.stream(values()).filter(n -> n.id.equals(id)).findFirst();
	}

	/** The plan selling {@code id} (a notebook id or {@link #ALL}). */
	public static Optional<String> planFor(String id) {
		return ALL.equals(id) ? Optional.of(ALL_PLAN) : byId(id).map(Notebook::planCode);
	}

	/** The notebooks a plan / order of {@code notebook} ({@code pro_plan.notebook}) gives. */
	public static List<String> granted(String notebook) {
		return ALL.equals(notebook) ? ids() : byId(notebook).map(n -> List.of(n.id)).orElse(List.of());
	}

	/**
	 * The combo price for a member who already owns some notebooks: the combo's list price minus the current prices
	 * of the owned ones, never below {@link Plan#MIN_PRICE}. Null when they own every notebook (nothing left to buy).
	 */
	public static Integer comboPrice(int comboVnd, List<String> owned, java.util.function.ToIntFunction<String> priceOf) {
		if (owned.containsAll(ids())) {
			return null;
		}
		long credit = owned.stream().filter(ids()::contains).mapToLong(priceOf::applyAsInt).sum();
		return (int) Math.max(Plan.MIN_PRICE, comboVnd - credit);
	}

}
