package com.vinhnq.api.rbac.domain;

import java.util.Set;

/** Create: all fields required. Update: null means unchanged; {@code key} is ignored (keys are immutable). */
public record RoleDraft(String key, String name, String description, Integer rank, Set<Permission> permissions) {
}
