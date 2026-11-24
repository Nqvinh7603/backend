package com.vinhnq.api.rbac.domain;

/** A role with the number of users holding it. */
public record RoleView(RoleDefinition role, long members) {
}
