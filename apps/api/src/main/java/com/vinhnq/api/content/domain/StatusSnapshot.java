package com.vinhnq.api.content.domain;

import java.util.List;

/**
 * Everything the web app needs to apply statuses: every override row (small: only items someone changed), plus a
 * version that changes on every edit and whenever a scheduled time passes, so web instances know when to revalidate.
 */
public record StatusSnapshot(String version, String catalogHash, List<StatusOverride> items) {
}
