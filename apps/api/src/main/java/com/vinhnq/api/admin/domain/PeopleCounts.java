package com.vinhnq.api.admin.domain;

/** Row count of each tab for the current search. */
public record PeopleCounts(long all, long pro, long newsletter, long admins) {

	public long of(PeopleFilter filter) {
		return switch (filter) {
			case ALL -> all;
			case PRO -> pro;
			case NEWSLETTER -> newsletter;
			case ADMINS -> admins;
		};
	}

}
