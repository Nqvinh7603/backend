package com.example.loyalty;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PointsGrantRepository extends JpaRepository<PointsGrant, Long> {

    Optional<PointsGrant> findByOrderId(long orderId);
}
