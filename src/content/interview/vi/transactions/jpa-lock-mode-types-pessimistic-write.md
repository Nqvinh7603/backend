---
title: "JPA có những LockModeType nào? Đã có isolation level cao hay distributed lock thì còn cần chúng không?"
level: mid
access: pro
order: 340
subtopic: concurrency-control
tags: [jpa, lock-mode, distributed-lock]
posts: [optimistic-va-pessimistic-locking]
related: [optimistic-locking-version-column, optimistic-vs-pessimistic-locking, lost-update-write-skew-serializable]
---

## Trả lời ngắn

JPA có hai nhóm khoá: **optimistic** (`OPTIMISTIC`, `OPTIMISTIC_FORCE_INCREMENT`: kiểm hoặc tăng version) và **pessimistic** (`PESSIMISTIC_READ` = `FOR SHARE`, `PESSIMISTIC_WRITE` = `FOR UPDATE`, `PESSIMISTIC_FORCE_INCREMENT`). Isolation cao hay distributed lock **không thay được** chúng.

```mermaid
flowchart TD
  Q{"Tranh chấp thế nào?"} -->|"thấp"| O["OPTIMISTIC<br/>kiểm version lúc commit"]
  Q -->|"cao, đọc rồi sửa"| W["PESSIMISTIC_WRITE<br/>FOR UPDATE"]
  O --> F["Sửa phần con aggregate<br/>OPTIMISTIC_FORCE_INCREMENT"]
  W --> N["Mọi đường ghi<br/>đều phải đọc có khoá"]
```

**3 ý phải nói:**

1. Optimistic **kiểm/tăng version**, pessimistic là **`FOR SHARE`/`FOR UPDATE`**; isolation cao không thay được: **REPEATABLE READ của MySQL vẫn cho lost update**.
2. `FOR UPDATE` **không chặn SELECT thường** (MVCC), nên **mọi đường code tranh chấp** phải dùng đọc có khoá.
3. Distributed lock có thể **hết hạn khi tiến trình vẫn đang ghi** (GC pause, partition, TTL): cần **version hoặc fencing token** ở DB làm chốt cuối.

## 1. Khai báo khoá trên repository thế nào?

```java
@Lock(LockModeType.PESSIMISTIC_WRITE)
@QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "2000"))
Optional<Account> findWithLockById(Long id);   // SELECT ... FOR UPDATE, chờ tối đa 2s
```

## 2. Mỗi mode dùng khi nào?

| Mode | SQL / hành vi | Dùng khi |
|---|---|---|
| `OPTIMISTIC` | Kiểm version lúc commit | Quyết định dựa trên dữ liệu chỉ đọc |
| `OPTIMISTIC_FORCE_INCREMENT` | Tăng version | Sửa phần con của aggregate (thêm `OrderLine`, tăng version `Order`) |
| `PESSIMISTIC_READ` | `FOR SHARE` | Đọc và cấm người khác sửa |
| `PESSIMISTIC_WRITE` | `FOR UPDATE` | Đọc rồi sửa, tranh chấp cao |
| `PESSIMISTIC_FORCE_INCREMENT` | `FOR UPDATE` + tăng version | Khoá và báo cho bên dùng optimistic |

## 3. `PESSIMISTIC_WRITE` chặn những ai?

**Không chặn SELECT thường**: nhờ MVCC, SELECT thường đọc snapshot, không chờ. Nó chỉ chặn ai cũng muốn khoá (`FOR UPDATE`/`FOR SHARE`), UPDATE hay DELETE dòng đó. Vì vậy **mọi đường code tham gia tranh chấp** đều phải dùng đọc có khoá; một đường đọc thường rồi ghi đè là phá hỏng.

## 4. Có distributed lock rồi còn cần version không?

Cần. Distributed lock (Redis/Redisson) giảm tranh chấp và việc thừa, nhưng có thể mất do **GC pause, network partition, TTL hết hạn**: hai tiến trình cùng nghĩ mình giữ khoá. **Version check hoặc fencing token** (số tăng dần đi kèm khoá) tại DB là chốt chặn cuối.

## Câu hỏi nối tiếp

- **`PESSIMISTIC_READ` sinh câu gì?** `FOR SHARE` trên PostgreSQL; `FOR SHARE`/`LOCK IN SHARE MODE` trên MySQL.
- **Hàng đợi việc dùng khoá sao?** `SKIP LOCKED` (hint lock timeout `-2` trong Hibernate).
- **Có nên luôn đặt lock timeout?** Có, để request không treo vô hạn khi tranh chấp.
- **Bẫy:** "`FOR UPDATE` làm người khác không đọc được dòng." Chỉ đọc có khoá mới phải chờ.
