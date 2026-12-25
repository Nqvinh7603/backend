package com.vinhnq.api.settings.domain;

/**
 * Who runs the site, shown in every page footer (Decree 248/2026, art. 4: name, address, tax code of the individual).
 * Typed by the owner in admin, never in the code: the repository is public. An empty name hides the block.
 */
public record SiteOwner(String name, String address, String taxCode, String phone) {

	public static final SiteOwner NONE = new SiteOwner("", "", "", "");

	public SiteOwner {
		name = clean(name);
		address = clean(address);
		taxCode = clean(taxCode);
		phone = clean(phone);
	}

	/** All three details the decree asks for; half a block is never published. */
	public boolean isComplete() {
		return !name.isEmpty() && !address.isEmpty() && !taxCode.isEmpty();
	}

	public boolean isEmpty() {
		return equals(NONE);
	}

	private static String clean(String value) {
		return value == null ? "" : value.strip();
	}

}
