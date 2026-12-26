package com.vinhnq.api.course.application;

import com.vinhnq.api.course.domain.Learners;
import com.vinhnq.api.course.domain.Learners.Via;
import com.vinhnq.api.course.persistence.EnrollmentRepository;
import com.vinhnq.api.shared.domain.PageResult;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Who joined the courses, for the admin screen. */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class CourseLearners {

	private final EnrollmentRepository enrollments;

	@Transactional(readOnly = true)
	public List<Learners.Stats> stats() {
		return enrollments.stats();
	}

	@Transactional(readOnly = true)
	public PageResult<Learners.Row> page(String course, Via via, String q, int page, int size) {
		String query = q == null ? "" : q.strip();
		return new PageResult<>(enrollments.learners(course, via, query, PageResult.offset(page, size), size), page, size,
				enrollments.total(course, via, query));
	}

}
