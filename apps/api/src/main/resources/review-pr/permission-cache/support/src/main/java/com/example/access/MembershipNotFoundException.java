package com.example.access;

public class MembershipNotFoundException extends RuntimeException {

    public MembershipNotFoundException(long orgId, long userId) {
        super("User " + userId + " is not a member of org " + orgId);
    }
}
