package com.vinhnq.api.course.application;

import com.vinhnq.api.access.application.FeatureFlags;
import com.vinhnq.api.access.domain.Flag;
import com.vinhnq.api.course.domain.Course;
import com.vinhnq.api.course.domain.Learners.Via;
import com.vinhnq.api.course.persistence.CourseRepository;
import com.vinhnq.api.course.persistence.EnrollmentRepository;
import com.vinhnq.api.pro.application.CoursePurchases;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Courses as checkout sees them. A paid order is honoured even if the flag was closed meanwhile: the money is already
 * in, and the course shows up for its buyer once the flag opens again.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class CourseOrders implements CoursePurchases {

	private final FeatureFlags flags;

	private final CourseRepository courses;

	private final EnrollmentRepository enrollments;

	@Override
	public boolean visibleTo(long userId) {
		return flags.isEnabledFor(Flag.COURSE, userId);
	}

	@Override
	public boolean published(String course) {
		return courses.published(course);
	}

	@Override
	public boolean owns(long userId, String course) {
		return courses.owns(userId, course);
	}

	@Override
	public int listPrice(String course) {
		return courses.course(course).map(Course::listPriceVnd).orElse(0);
	}

	@Override
	public void grant(long userId, String course, long orderId, Long confirmedBy) {
		courses.grant(userId, course, orderId, confirmedBy);
		enrollments.join(userId, course, Via.BOUGHT);
	}

}
