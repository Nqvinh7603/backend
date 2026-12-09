package com.example.reports;

/** Principal built from the verified JWT: the tenant comes from the token's tenant_id claim. */
public record TenantUser(long userId, long tenantId, String email) {
}
