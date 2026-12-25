---
title: "JPA có những LockModeType nào? Đã có isolation level cao hay distributed lock thì còn cần chúng không?"
level: mid
access: pro
order: 340
subtopic: concurrency-control
tier: extended
tags: [jpa, lock-mode, distributed-lock]
posts: [optimistic-va-pessimistic-locking]
related: [optimistic-locking-version-column, optimistic-vs-pessimistic-locking, lost-update-write-skew-serializable]
quiz:
  question: "Đường code A đọc số dư bằng `PESSIMISTIC_WRITE` rồi sửa; đường code B đọc bằng `findById` thường rồi sửa. Có an toàn không?"
  options:
    - "An toàn: `FOR UPDATE` chặn mọi câu đọc khác tới dòng đó"
    - "An toàn, vì Hibernate tự khoá mọi lần đọc trong transaction"
    - "Không: SELECT thường không bị `FOR UPDATE` chặn, vẫn có lost update"
    - "Không, vì `PESSIMISTIC_WRITE` chỉ khoá trong bộ nhớ Hibernate"
  answer: 2
  why: "`FOR UPDATE` không chặn đọc snapshot qua MVCC, nên đường B vẫn đọc giá trị cũ rồi ghi đè. Mọi đường code tranh chấp đều phải đọc có khoá; `PESSIMISTIC_WRITE` là khoá thật ở database, không phải trong bộ nhớ."
  wrong:
    - "`FOR UPDATE` chỉ chặn lệnh ghi và các câu đọc có khoá khác. SELECT thường vẫn đọc qua MVCC."
    - "Hibernate chỉ khoá khi được yêu cầu lock mode. `findById` thường sinh SELECT không khoá."
    - "Kết luận đúng nhưng lý do sai: `PESSIMISTIC_WRITE` sinh `SELECT ... FOR UPDATE`, là khoá dòng thật ở database."
---

## Trả lời ngắn

JPA có hai nhóm khoá: **optimistic** (kiểm cột version lúc ghi) và **pessimistic** (`PESSIMISTIC_READ` = `FOR SHARE`, `PESSIMISTIC_WRITE` = `FOR UPDATE`). Isolation cao hay distributed lock **không thay được** chúng.

```mermaid
flowchart TD
  Q{"Tranh chấp thế nào?"} -->|"thấp"| O["OPTIMISTIC<br/>kiểm version lúc commit"]
  Q -->|"cao, đọc rồi sửa"| W["PESSIMISTIC_WRITE<br/>FOR UPDATE"]
  O --> F["Sửa phần con aggregate<br/>OPTIMISTIC_FORCE_INCREMENT"]
  W --> N["Mọi đường ghi<br/>đều phải đọc có khoá"]
```






**3 ý phải nói:**

1. Optimistic kiểm version, pessimistic khoá dòng.
2. `FOR UPDATE` không chặn SELECT thường.
3. Distributed lock vẫn cần version làm chốt cuối.

## 1. Khai báo khoá thế nào?

Giống mượn chìa khoá phòng: cầm chìa (`PESSIMISTIC_WRITE`) thì người khác muốn sửa phải chờ.

```java
@Lock(LockModeType.PESSIMISTIC_WRITE)
@QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "2000"))
Optional<Account> findWithLockById(Long id);   // SELECT ... FOR UPDATE; PostgreSQL: Hibernate 7.1+ đặt lock_timeout 2s, Hibernate 6 bỏ qua
```

## 2. `PESSIMISTIC_WRITE` chặn ai?

Nó **không chặn SELECT thường** (đọc bản chụp qua MVCC). Chỉ ai cũng xin khoá hoặc UPDATE dòng đó mới phải chờ. Vì vậy **mọi đường code** cùng đọc-rồi-sửa phải dùng đọc có khoá; một chỗ dùng `findById` thường là hỏng.

## 3. Có distributed lock rồi còn cần version không?

Cần. Khoá Redis có thể **hết hạn khi tiến trình vẫn đang ghi** (GC dừng lâu, mạng đứt): hai bên cùng nghĩ mình giữ khoá. **Version hoặc fencing token** ở database chặn bên ghi muộn.

## Câu hỏi nối tiếp

- **Sửa phần con của aggregate (thêm dòng đơn hàng)?** `OPTIMISTIC_FORCE_INCREMENT` để tăng version của cha.
- **Có nên luôn đặt lock timeout?** Có, để request không chờ vô hạn. Hint JPA không phải database nào cũng nhận (Hibernate 6 trên PostgreSQL bỏ qua): đặt thêm `lock_timeout`.
- **Bẫy:** "`FOR UPDATE` làm người khác không đọc được." Chỉ người đọc có khoá mới phải chờ.
