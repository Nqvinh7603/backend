package com.vinhnq.api.course.domain;

import com.vinhnq.api.pro.domain.PaidMax;
import java.time.Instant;
import java.util.List;

/**
 * Whether one viewer may read the paid chapters, and why. {@code owned}: bought, for good. {@code maxUntil}: open
 * through a paid Max period until then (null = not now). {@code maxFrom}: a paid Max period that will open it starts
 * then (null = none, or already open). {@code staff}: manages the content, so reads drafts too. {@code member}: joined a
 * course that is free for members.
 */
public record CourseAccess(boolean owned, Instant maxUntil, Instant maxFrom, boolean staff, boolean member) {

	public static final CourseAccess NONE = new CourseAccess(false, null, null, false, false);

	/** A signed-in reader of a course that is not sold: open once they joined it. */
	public static CourseAccess ofMember(boolean staff, boolean joined) {
		return new CourseAccess(false, null, null, staff, joined);
	}

	/** {@code paidMax}: the viewer's paid Max periods that have not ended; only {@code includedPlans} count. */
	public static CourseAccess of(boolean owned, boolean staff, List<PaidMax> paidMax, List<String> includedPlans,
			Instant now) {
		List<PaidMax> counted = paidMax.stream().filter(m -> includedPlans.contains(m.planCode())).toList();
		Instant until = null;
		for (PaidMax m : counted) {
			// Periods bought back to back read as one.
			if (m.runsAt(until == null ? now : until)) {
				until = m.expiresAt();
			}
		}
		Instant from = until != null ? null
				: counted.stream().map(PaidMax::startsAt).filter(now::isBefore).min(Instant::compareTo).orElse(null);
		return new CourseAccess(owned, until, from, staff, false);
	}

	/** Every published chapter, not only the free one. */
	public boolean full() {
		return owned || maxUntil != null || staff || member;
	}

	public boolean canRead(Chapter.Info chapter) {
		return staff || (chapter.published() && (chapter.free() || full()));
	}

}
