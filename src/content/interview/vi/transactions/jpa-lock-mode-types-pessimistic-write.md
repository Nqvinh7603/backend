---
title: "JPA có những LockModeType nào? Đã có isolation level cao hay distributed lock thì còn cần chúng không?"
level: senior
access: pro
order: 100
tags: [jpa, lock-mode, distributed-lock]
posts: [optimistic-va-pessimistic-locking]
related: [optimistic-locking-version-column, optimistic-vs-pessimistic-locking, lost-update-write-skew-serializable]
---

## Trả lời ngắn

`OPTIMISTIC` (kiểm tra version lúc commit kể cả khi chỉ đọc), `OPTIMISTIC_FORCE_INCREMENT` (tăng version dù entity không đổi), `PESSIMISTIC_READ` (`FOR SHARE`), `PESSIMISTIC_WRITE` (`FOR UPDATE`), `PESSIMISTIC_FORCE_INCREMENT` (khoá và tăng version). Isolation level cao không thay được chúng: REPEATABLE READ của MySQL vẫn cho lost update. Distributed lock cũng không thay được, vì khoá có thể hết hạn trong khi tiến trình vẫn đang ghi.

## Giải thích sâu

```java
@Lock(LockModeType.PESSIMISTIC_WRITE)
@QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "2000"))
Optional<Account> findWithLockById(Long id);
```

`OPTIMISTIC_FORCE_INCREMENT` dùng khi sửa phần con của aggregate: thêm `OrderLine` nhưng muốn version của `Order` tăng để hai người sửa cùng đơn hàng vẫn phát hiện xung đột.

`PESSIMISTIC_WRITE` không chặn SELECT thường của transaction khác: nhờ MVCC, SELECT thường đọc snapshot và không chờ. Nó chỉ chặn ai cũng muốn khoá (`FOR UPDATE`/`FOR SHARE`), UPDATE hay DELETE dòng đó. Vì vậy mọi đường code tham gia tranh chấp đều phải dùng current read có khoá; một đường đọc thường rồi ghi đè sẽ phá vỡ nó.

Vì sao cần cả distributed lock (Redis/Redisson) lẫn optimistic locking: distributed lock giảm tranh chấp, tránh làm việc thừa (chỉ một worker xử lý một job), nhưng có thể mất do GC pause, network partition, TTL hết hạn; khi đó hai tiến trình cùng nghĩ mình giữ khoá. Version check (hoặc fencing token) tại DB là chốt chặn cuối cùng đảm bảo tính đúng đắn.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: `PESSIMISTIC_READ` trên PostgreSQL và MySQL sinh câu gì? `FOR SHARE` (PG), `FOR SHARE`/`LOCK IN SHARE MODE` (MySQL).
- Ý Senior: luôn đặt lock timeout; dùng `SKIP LOCKED` (hint `-2`) cho hàng đợi việc.
- **Hiểu lầm thường gặp:** `FOR UPDATE` làm người khác không đọc được dòng. Chỉ đọc có khoá mới phải chờ.
