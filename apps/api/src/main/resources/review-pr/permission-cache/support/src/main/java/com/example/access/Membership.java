package com.example.access;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;

@Entity
public class Membership {

    @Id
    private Long id;
    private long orgId;
    private long userId;

    @ManyToOne
    private OrgRole role;

    public void changeRole(OrgRole role) {
        this.role = role;
    }
}
