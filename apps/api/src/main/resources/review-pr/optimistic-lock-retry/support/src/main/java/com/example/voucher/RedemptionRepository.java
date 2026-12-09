package com.example.voucher;

import org.springframework.data.jpa.repository.JpaRepository;

public interface RedemptionRepository extends JpaRepository<Redemption, Long> {

    boolean existsByVoucherIdAndUserId(long voucherId, long userId);
}
