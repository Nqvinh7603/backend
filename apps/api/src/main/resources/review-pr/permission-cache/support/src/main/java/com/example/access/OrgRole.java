package com.example.access;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;

@Entity
public class OrgRole {

    @Id
    private Long id;
    private String name;
}
