package com.vinhnq.api.admin.domain;

import java.util.List;

/** @param nextAfterId keyset cursor of the following page, null on the last page */
public record PeoplePage(List<Person> items, Long nextAfterId, long total, PeopleCounts counts) {
}
