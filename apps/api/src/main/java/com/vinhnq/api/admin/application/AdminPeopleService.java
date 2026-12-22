package com.vinhnq.api.admin.application;

import com.vinhnq.api.admin.domain.PeopleCounts;
import com.vinhnq.api.admin.domain.PeoplePage;
import com.vinhnq.api.admin.domain.PeopleQuery;
import com.vinhnq.api.admin.domain.Person;
import com.vinhnq.api.admin.persistence.PeopleRepository;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The admin people table: one row per registered user with role, Pro, newsletter and source, plus tab counts. */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class AdminPeopleService {

	private final PeopleRepository people;

	/** Reads one more row than asked to know whether a next page exists; the page and counts share a snapshot. */
	@Transactional(readOnly = true)
	public PeoplePage page(PeopleQuery query) {
		List<Person> rows = people.page(query, query.size() + 1);
		boolean hasMore = rows.size() > query.size();
		List<Person> items = hasMore ? rows.subList(0, query.size()) : rows;
		PeopleCounts counts = people.counts(query.search());
		boolean hasCursor = hasMore && query.sort() == null;
		return new PeoplePage(List.copyOf(items), hasCursor ? items.getLast().id() : null, counts.of(query.filter()),
				counts);
	}

}
