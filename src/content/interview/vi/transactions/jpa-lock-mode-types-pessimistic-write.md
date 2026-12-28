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

`PESSIMISTIC_READ` là `FOR SHARE`, `PESSIMISTIC_WRITE` là `FOR UPDATE`, còn `OPTIMISTIC` kiểm cột version. Isolation cao hay distributed lock không thay được chúng.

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
3. Có distributed lock vẫn cần version.

## 1. `@Lock` thêm `FOR UPDATE` vào câu SELECT

Method dưới đây vẫn tìm theo id, nhưng SQL sinh ra có thêm phần khoá và chờ khoá tối đa 2 giây:

```java
@Lock(LockModeType.PESSIMISTIC_WRITE)
@QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "2000"))
Optional<Account> findWithLockById(Long id);   // SELECT ... FOR UPDATE; PostgreSQL: Hibernate 7.1+ đặt lock_timeout 2s, Hibernate 6 bỏ qua
```

Ít tranh chấp thì chọn `@Version`: không ai phải chờ, thỉnh thoảng có người phải làm lại. Nhiều request cùng sửa một dòng thì `PESSIMISTIC_WRITE` đỡ phải retry liên tục.

## 2. `findById` thường vẫn đọc được dòng đang khoá

SELECT thường đọc snapshot qua MVCC nên không chờ `FOR UPDATE`. Giả sử method rút tiền đọc có khoá, còn method hoàn tiền dùng `findById` rồi `save`. Method hoàn tiền đọc số dư cũ rồi ghi đè, lần rút tiền bị mất. Mọi chỗ đọc rồi sửa cùng một dòng đều phải đọc có khoá.

## 3. Isolation và khoá Redis vẫn để lọt lần ghi muộn

Isolation level chỉ có tác dụng trong một transaction. Mở form ở request này, bấm lưu ở request khác là hai transaction, cần version mới biết có người đã sửa ở giữa.

Khoá Redis có thể hết hạn khi tiến trình còn đang ghi, ví dụ GC dừng lâu. Hai bên cùng tưởng mình giữ khoá, và chỉ version hoặc fencing token ở database chặn được bên ghi muộn.

## Câu hỏi nối tiếp

- **Thêm dòng vào đơn hàng thì khoá gì?** `OPTIMISTIC_FORCE_INCREMENT`, để version của đơn hàng cũng tăng.
- **Có nên luôn đặt lock timeout?** Có. Hibernate 6 trên PostgreSQL bỏ qua hint JPA, nên đặt thêm `lock_timeout`.
- **Bẫy:** Tưởng `FOR UPDATE` chặn mọi người đọc nên chỉ khoá ở một method. Method còn lại vẫn đọc số cũ và ghi đè.
