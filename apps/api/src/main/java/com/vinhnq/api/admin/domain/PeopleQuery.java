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
	 */
	public record PeopleSearch(String query, String role, String status) {
	}

}
