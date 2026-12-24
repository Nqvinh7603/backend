package com.example.loyalty;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface LoyaltyAccountRepository extends JpaRepository<LoyaltyAccount, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select l from LoyaltyAccount l where l.customerId = :customerId")
    Optional<LoyaltyAccount> findByCustomerIdForUpdate(long customerId);
}
