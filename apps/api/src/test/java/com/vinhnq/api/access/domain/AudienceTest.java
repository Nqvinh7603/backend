package com.vinhnq.api.access.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Each audience includes every narrower one; OFF is nobody, EVERYONE includes guests. */
class AudienceTest {

	private static final Viewer FREE = viewer(false, false, false, false);

	private static final Viewer PRO = viewer(false, false, false, true);

	private static final Viewer MAX = viewer(false, false, true, true);

	private static final Viewer STAFF = viewer(false, true, false, false);

	private static final Viewer OWNER = viewer(true, true, false, false);

	@Test
	void givenEachViewer_whenAskingEveryAudience_thenTheWidestAudiencesIncludeThem() {
		assertThat(audiencesOf(Viewer.GUEST)).containsExactly(Audience.EVERYONE);
		assertThat(audiencesOf(FREE)).containsExactly(Audience.MEMBER, Audience.EVERYONE);
		assertThat(audiencesOf(PRO)).containsExactly(Audience.PRO, Audience.MEMBER, Audience.EVERYONE);
		assertThat(audiencesOf(MAX)).containsExactly(Audience.MAX, Audience.PRO, Audience.MEMBER, Audience.EVERYONE);
		assertThat(audiencesOf(STAFF)).containsExactly(Audience.STAFF, Audience.MAX, Audience.PRO, Audience.MEMBER,
				Audience.EVERYONE);
		assertThat(audiencesOf(OWNER)).containsExactly(Audience.OWNER, Audience.STAFF, Audience.MAX, Audience.PRO,
				Audience.MEMBER, Audience.EVERYONE);
	}

	@Test
	void givenAnAudience_whenMovingToAWiderOne_thenItWidens() {
		assertThat(Audience.OWNER.widensTo(Audience.EVERYONE)).isTrue();
		assertThat(Audience.EVERYONE.widensTo(Audience.MEMBER)).isFalse();
		assertThat(Audience.STAFF.widensTo(Audience.STAFF)).isFalse();
	}

	@Test
	void givenTheMaxFlag_thenOnlyPreviewAndLaunchMakeSense() {
		assertThat(Flag.PRO_MAX.audiences()).containsExactlyInAnyOrder(Audience.STAFF, Audience.EVERYONE);
		assertThat(Flag.REVIEW_PR.envVariable()).contains("REVIEW_PR_PUBLIC");
		assertThat(Flag.PRO_MAX.envVariable()).isEmpty();
	}

	private static List<Audience> audiencesOf(Viewer viewer) {
		return Arrays.stream(Audience.values()).filter(a -> a.includes(viewer)).toList();
	}

	private static Viewer viewer(boolean owner, boolean staff, boolean max, boolean pro) {
		return new Viewer() {

			@Override
			public boolean signedIn() {
				return true;
			}

			@Override
			public boolean owner() {
				return owner;
			}

			@Override
			public boolean staff() {
				return staff;
			}

			@Override
			public boolean max() {
				return max;
			}

			@Override
			public boolean pro() {
				return pro;
			}

		};
	}

}
