package com.vinhnq.api.pro.application;

/**
 * What checkout needs to know about courses. Implemented by the course module, which owns the courses and who bought
 * them; payments only call this port, so the pro module does not depend on it.
 */
public interface CoursePurchases {

	/** May this member see and order courses now (the {@code course} feature flag)? */
	boolean visibleTo(long userId);

	/** Has the course at least one published chapter? A course that is announced in the tables only is not for sale. */
	boolean published(String course);

	/** Did this member buy the course (for good)? Reading it through Max does not count: buying it still adds something. */
	boolean owns(long userId, String course);

	/** The course's regular price, shown next to the plan's (early) price. */
	int listPrice(String course);

	/** The order was paid: the course is the member's for good. Does nothing when they already own it. */
	void grant(long userId, String course, long orderId, Long confirmedBy);

}
