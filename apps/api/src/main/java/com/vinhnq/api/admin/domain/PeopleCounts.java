package com.vinhnq.api.admin.domain;

/** Row count of each tab for the current search. */
/** {@code newsletter} repeats {@code consented}: the consent tab's count under its old name, for older web builds. */
public record PeopleCounts(long all, long pro, long consented, long admins, long newsletter) {

	public PeopleCounts(long all, long pro, long consented, long admins) {
		this(all, pro, consented, admins, consented);
	}


	public long of(PeopleFilter filter) {
		return switch (filter) {
			case ALL -> all;
			case PRO -> pro;
			case CONSENTED -> consented;
			case ADMINS -> admins;
		};
	}

}
