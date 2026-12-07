package com.vinhnq.api.admin.domain;

/**
 * One page of the people table, newest account first. {@code afterId} (keyset, from {@code next}) wins over
 * {@code offset} (a numbered page).
 *
 * @param search name/email substring, role key and status; they also scope the tab counts
 */
public record PeopleQuery(PeopleSearch search, PeopleFilter filter, Long afterId, int offset, int size) {

	/**
	 * @param query case-insensitive substring of name or email, or null
	 * @param role role key, or null
	 * @param status ACTIVE or DISABLED, or null
	 * @param plan PRO (live Pro), PAID (live Pro with a live PAYMENT period), GIFTED (live Pro without one), FREE (no
	 * live Pro) or LIFETIME (live Pro without an end), or null
	 * @param consent true = consented to marketing email, false = not (never asked or withdrew), or null
	 */
	public record PeopleSearch(String query, String role, String status, String plan, Boolean consent) {

		public PeopleSearch(String query, String role, String status) {
			this(query, role, status, null, null);
		}

	}

}
