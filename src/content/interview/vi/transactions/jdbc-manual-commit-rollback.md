---
title: "Dùng JDBC thuần, làm sao để hai câu UPDATE chuyển tiền cùng thành công hoặc cùng huỷ?"
level: junior
access: pro
order: 120
subtopic: acid-isolation
tier: extended
tags: [jdbc, transaction, commit, rollback, preparedstatement]
posts: [connection-pool-hikaricp, transaction-isolation-locking]
related: [acid-transaction-properties, sql-injection-prevention-java, transactional-self-invocation-rollback-rules]
quiz:
  question: "Code JDBC chạy hai `executeUpdate()` trừ và cộng tiền, autocommit vẫn bật. Câu thứ hai lỗi. Chuyện gì xảy ra?"
  options:
    - "Cả hai câu tự rollback vì cùng một method Java"
    - "Câu thứ nhất đã commit: tiền bị trừ mà không được cộng"
    - "Database chờ đến khi đóng connection mới quyết định"
    - "Driver JDBC tự chạy lại câu thứ hai đến khi thành công"
  answer: 1
  why: "Autocommit bật thì mỗi câu là một transaction riêng, commit ngay khi chạy xong. Muốn gộp hai câu thì `setAutoCommit(false)`, rồi `commit()` hoặc `rollback()` trên cùng connection."
  wrong:
    - "Database không biết gì về method Java. Autocommit bật thì mỗi câu là một transaction riêng."
    - "Không có gì treo lại cả: autocommit commit từng câu ngay khi nó chạy xong."
    - "Driver JDBC không tự retry. Nó ném `SQLException` ra cho code xử lý."
---

## Trả lời ngắn

JDBC mặc định commit từng câu SQL ngay khi chạy xong. Muốn gộp hai câu thì tắt autocommit, xong cả hai mới `commit()`, có lỗi thì `rollback()`.

```mermaid
flowchart TD
  A["setAutoCommit(false)"] --> B["UPDATE trừ tiền"]
  B --> C["UPDATE cộng tiền"]
  C -->|"ok"| D["commit()"]
  B -->|"lỗi"| E["rollback()"]
  C -->|"lỗi"| E
```

**3 ý phải nói:**

1. Một transaction là một connection.
2. Lỗi thì rollback rồi ném tiếp.
3. Tham số qua `PreparedStatement`.

## 1. Tắt autocommit để hai câu UPDATE chung một transaction

Để autocommit bật thì câu trừ tiền commit ngay. Câu cộng tiền lỗi sau đó là người gửi mất tiền, người nhận không có gì, và `rollback()` cũng không lấy lại được. Vì vậy phải tắt nó trước câu đầu tiên:

```java
try (Connection con = dataSource.getConnection()) {
    con.setAutoCommit(false);
    try (PreparedStatement debit = con.prepareStatement("UPDATE account SET balance = balance - ? WHERE id = ? AND balance >= ?");
         PreparedStatement credit = con.prepareStatement("UPDATE account SET balance = balance + ? WHERE id = ?")) {
        debit.setBigDecimal(1, amount); debit.setLong(2, fromId); debit.setBigDecimal(3, amount);
        if (debit.executeUpdate() != 1) throw new InsufficientFundsException(fromId);
        credit.setBigDecimal(1, amount); credit.setLong(2, toId);
        if (credit.executeUpdate() != 1) throw new IllegalStateException("Không có tài khoản " + toId);
        con.commit();
    } catch (SQLException | RuntimeException e) {
        con.rollback();
        throw e;
    }
}
```

Nhớ kiểm số dòng `executeUpdate()` trả về. Không đủ tiền hoặc sai tài khoản nhận thì SQL không báo lỗi, nó chỉ sửa 0 dòng.

## 2. Ba lỗi làm hỏng transaction JDBC

- Mở connection mới cho câu thứ hai. Hai connection là hai transaction, rollback bên này không huỷ được bên kia.
- `catch` rồi chỉ ghi log. Transaction còn mở và giữ khoá tới khi connection đóng, nơi gọi thì tưởng đã chuyển xong.
- Dùng lại connection mà quên bật autocommit. HikariCP tự đặt lại khi trả về pool, còn với `DriverManager` bạn phải tự làm.

## Câu hỏi nối tiếp

- **Spring làm việc này ở đâu?** `@Transactional` lo mở, commit, rollback và gắn connection vào thread đang chạy.
- **Vì sao câu trừ tiền có `balance >= ?`?** Để database vừa kiểm vừa trừ trong một câu, không ai chen vào giữa được.
- **Bẫy:** Đặt hai câu SQL trong cùng một method Java không gộp chúng thành một transaction. Quên `setAutoCommit(false)` thì mỗi câu vẫn commit riêng.
