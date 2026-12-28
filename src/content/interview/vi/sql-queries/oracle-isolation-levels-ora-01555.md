---
title: "Oracle có những isolation level nào? Vì sao báo cáo chạy lâu chết với ORA-01555?"
level: senior
access: pro
order: 770
subtopic: oracle
tags: [oracle, isolation-level, mvcc, undo]
posts: [transaction-ben-trong-mvcc-undo-log, transaction-isolation-locking, transaction-gay-hai-va-cach-tim]
related: [isolation-levels-read-anomalies, mvcc-read-view-innodb-postgresql, lost-update-write-skew-serializable]
quiz:
  question: "Báo cáo đọc bảng đơn hàng suốt 40 phút trong lúc app ghi liên tục, rồi dừng với lỗi ORA-01555. Vì sao?"
  options:
    - "App khoá bảng nên báo cáo chờ quá lâu"
    - "Báo cáo đọc phải dữ liệu chưa commit"
    - "Hai bên deadlock, Oracle huỷ báo cáo"
    - "Bản cũ của dòng cần đọc đã bị ghi đè trong undo"
  answer: 3
  why: "Câu lệnh phải thấy dữ liệu đúng như lúc nó bắt đầu, nên Oracle dựng lại bản cũ từ undo. App ghi nhiều làm undo bị dùng lại; bản cũ mất thì báo snapshot too old."
  wrong:
    - "Trong Oracle, ghi không chặn đọc. `SELECT` thường không chờ khoá."
    - "Oracle không có dirty read ở bất kỳ mức nào."
    - "`SELECT` thường không giữ khoá dòng, nên không có vòng chờ với app."
---

## Trả lời ngắn

Oracle có `READ COMMITTED` (mặc định), `SERIALIZABLE` và `READ ONLY`. Đọc và ghi không chặn nhau nhờ bản cũ trong undo. Bản cũ bị ghi đè thì ra ORA-01555: snapshot too old.

| Mức | Thấy dữ liệu của lúc | Phải chịu |
|---|---|---|
| `READ COMMITTED` | Câu lệnh bắt đầu | Đọc hai lần ra khác nhau |
| `SERIALIZABLE` | Transaction bắt đầu | ORA-08177, phải chạy lại |
| `READ ONLY` | Transaction bắt đầu | Không ghi được |

**3 ý phải nói:**

1. Không có dirty read.
2. Không có `REPEATABLE READ`.
3. ORA-01555 là mất bản cũ, dữ liệu vẫn nguyên.

## 1. ORA-01555 xảy ra khi undo đã ghi đè bản cũ

Báo cáo bắt đầu lúc 09:00 nên phải thấy đơn 7 của lúc đó, dù app đã sửa nó lúc 09:10. Oracle dựng lại bản cũ từ undo, mà undo có hạn.

```mermaid
sequenceDiagram
  participant R as Báo cáo
  participant U as Undo
  participant A as App
  Note over R: 09:00 bắt đầu đọc
  A->>U: 09:10 sửa đơn 7, bản cũ vào undo
  A->>U: 09:35 ghi nhiều, chỗ cũ bị dùng lại
  R->>U: 09:38 cần đơn 7 của lúc 09:00
  U-->>R: Không còn: ORA-01555
```

Sửa theo thứ tự:

1. Rút ngắn báo cáo: thêm index, chia theo ngày.
2. Đừng vừa duyệt cursor vừa `COMMIT`: job tự ghi đè undo nó sắp cần.
3. Tăng undo và `UNDO_RETENTION`. Oracle không cam kết giữ đủ.

## 2. Spring đặt `REPEATABLE_READ` thì driver báo ORA-17030

Cần hai lần đọc khớp nhau thì dùng `SERIALIZABLE` và chuẩn bị chạy lại:

```java
@Transactional(isolation = Isolation.SERIALIZABLE)
public void closeDay(LocalDate day) { /* đọc tổng, ghi sổ */ }
// Nơi gọi: gặp ORA-08177 thì gọi lại cả method, tối đa vài lần
```

ORA-08177 ra khi bạn sửa dòng mà người khác đã sửa và commit sau lúc transaction bắt đầu.

## 3. `SERIALIZABLE` vẫn để lọt write skew

Mỗi ca phải còn ít nhất một người trực. Hai transaction đều đếm hai người, mỗi bên cho một người nghỉ. Chúng sửa hai dòng khác nhau nên đều commit, và ca đó trống.

Để chặn, cho cả hai cùng `UPDATE` dòng của ca trực. Bên đến sau nhận ORA-08177.

## Câu hỏi nối tiếp

- **PostgreSQL có lỗi này không?** Không. Bản cũ nằm trong bảng chờ `VACUUM`, transaction dài thì bảng phình.
- **`readOnly = true` của Spring đủ chưa?** Mặc định chỉ là gợi ý. Bật `enforceReadOnly` ở `JdbcTransactionManager` thì mới gửi `SET TRANSACTION READ ONLY`.
- **Bẫy:** Đặt `SERIALIZABLE` khắp nơi thì write skew vẫn lọt, chỗ nào quên chạy lại thì người dùng nhận lỗi.
