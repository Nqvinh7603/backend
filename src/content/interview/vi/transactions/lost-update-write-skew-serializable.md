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

Lost update làm mất một lần cập nhật. Write skew phá quy tắc chung dù không ai ghi đè ai, muốn chặn thì dùng SERIALIZABLE hoặc khoá cả tập đã đọc.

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

## 1. Lost update: rút 100 và 200 từ số dư 500

Hai giao dịch cùng đọc ra 500. Một bên ghi 400, bên kia ghi đè 300. Số dư cuối là 300, đúng ra là 200.

Gọn nhất là để database tự trừ: `UPDATE ... SET balance = balance - 100`. Phải tính trong Java thì đọc bằng `FOR UPDATE` hoặc dùng cột version. Ở REPEATABLE READ, PostgreSQL báo lỗi cho bên ghi sau, còn MySQL cứ để ghi đè.

## 2. Write skew: hai bác sĩ cùng xin nghỉ trực

Ca trực phải luôn còn ít nhất một người. Hai bác sĩ cùng đọc thấy còn 2, mỗi người sửa dòng của mình thành nghỉ rồi commit. Ca trực còn 0 người, mà version trên từng dòng không phát hiện được vì không dòng nào bị ghi đè.

Biết rõ cần khoá những dòng nào thì `FOR UPDATE` tất cả bác sĩ đang trực trước khi đếm. Khó xác định thì dùng SERIALIZABLE.

## 3. Retry cả transaction khi gặp lỗi `40001`

PostgreSQL huỷ một bên với SQLSTATE `40001`. Dữ liệu bên đó đã đọc không còn đúng, nên phải chạy lại từ câu SELECT đầu tiên. Giới hạn số lần và chờ ngẫu nhiên giữa các lần. Email thì gửi sau commit, kẻo mỗi lần retry lại thêm một thư.

## Câu hỏi nối tiếp

- **Trong Spring đặt retry ở đâu?** Bọc ngoài method `@Transactional`, ví dụ bằng `@Retryable` của Spring Framework 7.
- **Tỉ lệ bị huỷ cao thì sao?** Rút ngắn transaction, khoá tường minh những dòng hay tranh chấp.
- **Bẫy:** Hiểu SERIALIZABLE là chạy lần lượt từng transaction rồi bỏ qua retry. PostgreSQL vẫn chạy song song, và người dùng sẽ nhận lỗi `40001`.
