package com.vinhnq.api.shared.realtime;

import java.util.Map;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

/**
 * What features call to push a live event to browsers (SSE, {@code GET /api/events/stream}). Best effort: an event is
 * a hint to refresh or a toast, never the only copy of anything (the page still reads the truth from the API, and
 * checkout keeps polling as a fallback). A no-op while REDIS_URL is unset.
 * <p>
 * Payloads: ids, codes, enum names and counts; no emails, names or amounts tied to a person in staff events.
 * Streaming hook (AI interview grading, not on main yet): send chunks with {@link #toUser} and one type such as
 * {@code interview.delta} carrying {@code {attempt, seq, text}}, then {@code interview.done}.
 */
@Component
public class LiveEvents {

	private final ClusterBus bus;

	LiveEvents(ObjectProvider<ClusterBus> bus) {
		this.bus = bus.getIfAvailable();
	}

	public boolean enabled() {
		return bus != null;
	}

	/** To every open stream of one user, on any instance. */
	public void toUser(long userId, String type, Map<String, Object> data) {
		if (bus != null) {
			bus.publish(ClusterMessage.LIVE, "user:" + userId, type, data);
		}
	}

	/** To every open stream whose user holds this permission (rbac key, e.g. {@code orders.view}). */
	public void toPermission(String permissionKey, String type, Map<String, Object> data) {
		if (bus != null) {
			bus.publish(ClusterMessage.LIVE, "perm:" + permissionKey, type, data);
		}
	}

}
