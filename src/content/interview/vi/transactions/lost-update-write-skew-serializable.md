---
title: "Lost update và write skew là gì? Isolation level nào chặn được và ứng dụng phải retry ra sao?"
level: senior
access: max
order: 150
subtopic: acid-isolation
tier: extended
tags: [lost-update, write-skew, serializable, retry]
posts: [transaction-isolation-locking, transaction-ben-trong-mvcc-undo-log]
related: [isolation-levels-read-anomalies, optimistic-vs-pessimistic-locking, jpa-lock-mode-types-pessimistic-write]
quiz:
  question: "Ca trực cần ít nhất 1 bác sĩ, đang có 2. Hai bác sĩ cùng đọc thấy còn 2, mỗi người sửa dòng của mình thành nghỉ, cùng commit. Đây là gì?"
  options:
    - "Write skew: ghi khác dòng nhưng cùng phá invariant"
    - "Lost update: một cập nhật ghi đè cái kia"
    - "Dirty read: đọc dữ liệu chưa commit"
    - "Deadlock: hai bên chờ khoá của nhau"
  answer: 0
  why: "Mỗi bên sửa dòng khác nhau nên không có ghi đè, nhưng cộng lại còn 0 bác sĩ; chỉ SERIALIZABLE hoặc explicit lock cả tập chặn được. Lost update là hai bên ghi đè cùng một dòng."
  wrong:
    - "Lost update cần hai bên ghi cùng một dòng. Ở đây mỗi bác sĩ sửa dòng của mình, cả hai lần ghi đều còn nguyên."
    - "Cả hai đều đọc dữ liệu đã commit (còn 2 bác sĩ). Không ai đọc thay đổi chưa commit của ai."
    - "Không bên nào phải chờ bên nào, cả hai commit thành công. Chính vì thế invariant mới bị phá."
---

## Trả lời ngắn

**Lost update**: hai bên **ghi đè cùng một dòng**, mất một cập nhật. **Write skew**: mỗi bên ghi **dòng khác nhau** nhưng cộng lại phá luật chung; chỉ **SERIALIZABLE hoặc explicit lock** chặn được.

```mermaid
flowchart TD
  R["Ca trực 2 bác sĩ<br/>quy tắc: ít nhất 1"] --> A["A đọc: còn 2<br/>xin nghỉ, sửa dòng A"]
  R --> B["B đọc: còn 2<br/>xin nghỉ, sửa dòng B"]
  A --> Z["Cùng commit: còn 0<br/>phá bất biến"]
  B --> Z
  Z -->|"chặn bằng"| F["SERIALIZABLE hoặc<br/>FOR UPDATE cả tập"]
```






**3 ý phải nói:**

1. Lost update: ghi đè cùng dòng.
2. Write skew: ghi khác dòng.
3. SERIALIZABLE huỷ một bên, phải retry.

## 1. Hai lỗi trông thế nào?

Giống hai người cùng xem lịch trực rồi cùng xin nghỉ: ai cũng thấy "còn người khác trực", kết quả không còn ai.

- **Lost update**: số dư 500, hai bên cùng đọc 500, một bên ghi 400, bên kia ghi 300. Kết quả 300 thay vì 200.
- **Write skew**: luật "ít nhất một bác sĩ trực". Hai bác sĩ cùng thấy còn 2, mỗi người sửa dòng của mình thành nghỉ: còn 0.

## 2. Chống thế nào?

| Lỗi | Cách chống |
|---|---|
| Lost update | `UPDATE ... SET balance = balance - 100`, `FOR UPDATE` hoặc version |
| Write skew | `FOR UPDATE` cả tập đã đọc, hoặc SERIALIZABLE |

MySQL REPEATABLE READ **không** chặn lost update; PostgreSQL REPEATABLE READ thì báo lỗi.

## 3. Dùng SERIALIZABLE thì retry thế nào?

PostgreSQL huỷ một bên với mã **`40001`**. Retry **cả transaction**, vòng retry nằm **ngoài** transaction, giới hạn số lần, chờ ngẫu nhiên giữa các lần. Việc không lặp được (gửi email) để sau commit.

## Câu hỏi nối tiếp

- **Retry trong Spring đặt ở đâu?** Bọc ngoài method `@Transactional`, ví dụ `@Retryable` của Spring Framework 7.
- **Tỉ lệ huỷ cao?** Thu hẹp transaction, khoá tường minh ở điểm nóng.
- **Bẫy:** "SERIALIZABLE là chạy lần lượt từng transaction." Nó chỉ đảm bảo kết quả giống như chạy lần lượt.
