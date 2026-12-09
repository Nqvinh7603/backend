package com.example.access;

import java.util.Collection;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface MembershipRepository extends JpaRepository<Membership, Long> {

    Optional<Membership> findByOrgIdAndUserId(long orgId, long userId);

    @Query("select p.code from Membership m join m.role r join r.permissions p"
            + " where m.userId = :userId and m.orgId = :orgId")
    Collection<String> findPermissionCodes(long userId, long orgId);
}
