package com.example.orders.outbox;

import java.time.Instant;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface OutboxRepository extends JpaRepository<OutboxEvent, Long> {

    List<OutboxEvent> findByStatusOrderByIdAsc(OutboxStatus status); //#unbounded-batch

    @Modifying
    @Query("delete from OutboxEvent e where e.status = com.example.orders.outbox.OutboxStatus.SENT" //#ok-1
            + " and e.sentAt < :cutoff") //#ok-1
    int deleteSentBefore(Instant cutoff); //#ok-2
}
