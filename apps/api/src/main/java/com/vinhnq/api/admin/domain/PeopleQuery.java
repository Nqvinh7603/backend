package com.vinhnq.api.admin.domain;

/**
 * One page of the people table. {@code afterId} (keyset, from {@code next}) wins over {@code offset} (a numbered page)
 * and only works in the default order.
 *
 * @param search name/email substring, role key and status; they also scope the tab counts
 * @param sort column order, or null for the default: newest account first, or most recently seen first when online
 */
public record PeopleQuery(PeopleSearch search, PeopleFilter filter, PeopleSort sort, Long afterId, int offset, int size) {

	/**
	 * @param query case-insensitive substring of name or email, or null
	 * @param role role key, or null
	 * @param status ACTIVE or DISABLED, or null
	 * @param plan PRO (any live plan, Pro or Max), MAX (Max running today), PRO_TIER (Pro running today), LIFETIME
	 * (live plan without an end), NOTEBOOK (owns a notebook), FREE (no live plan), PAID / GIFTED (kept for old links:
	 * live plan with / without a live PAYMENT period), or null
	 * @param consent true = consented to marketing email, false = not (never asked or withdrew), or null
	 * @param online true = only people with a heartbeat in the last 2 minutes, most recent first
	 * @param source where the live plan came from, as the people table's second token shows it: PAID (a live PAYMENT
	 * period), GIFTED (not paid: admin grant, invite, gift code), EARNED (not paid, only referral / contribution
	 * periods besides gift codes), or null
	 */
	public record PeopleSearch(String query, String role, String status, String plan, Boolean consent, boolean online,
			String source) {

		public PeopleSearch(String query, String role, String status) {
			this(query, role, status, null, null, false, null);
		}

		public PeopleSearch(String query, String role, String status, String plan, Boolean consent) {
			this(query, role, status, plan, consent, false, null);
		}

		public PeopleSearch(String query, String role, String status, String plan, Boolean consent, boolean online) {
			this(query, role, status, plan, consent, online, null);
		}

	}

}
