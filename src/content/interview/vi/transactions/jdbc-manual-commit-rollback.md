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

Mặc định JDBC **autocommit**: mỗi câu SQL tự commit. Muốn gộp nhiều câu thành một transaction: `setAutoCommit(false)` rồi **`commit()`** khi xong hoặc **`rollback()`** khi lỗi, tất cả trên **cùng một connection**.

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

## 1. Code trông thế nào?

Giống chuyển khoản ở quầy: giao dịch viên chỉ đóng dấu khi cả hai bút toán đã ghi xong.

```java
try (Connection con = dataSource.getConnection()) {
    con.setAutoCommit(false);
    try (PreparedStatement debit = con.prepareStatement("UPDATE account SET balance = balance - ? WHERE id = ? AND balance >= ?");
         PreparedStatement credit = con.prepareStatement("UPDATE account SET balance = balance + ? WHERE id = ?")) {
        debit.setBigDecimal(1, amount); debit.setLong(2, fromId); debit.setBigDecimal(3, amount);
        if (debit.executeUpdate() != 1) throw new InsufficientFundsException(fromId);
        credit.setBigDecimal(1, amount); credit.setLong(2, toId);
        credit.executeUpdate();
        con.commit();
    } catch (SQLException | RuntimeException e) {
        con.rollback();
        throw e;
    }
}
```

## 2. Lỗi hay gặp?

- **Mở connection mới cho câu thứ hai**: hai connection là hai transaction, rollback một bên không cứu được bên kia.
- **`catch` rồi chỉ log**: transaction treo đến khi connection đóng, người gọi tưởng thành công.
- **Quên trả autocommit về**: pool như HikariCP tự reset khi trả connection, nhưng `DriverManager` thì không.

## Câu hỏi nối tiếp

- **Spring làm việc này ở đâu?** `@Transactional` mở, commit, rollback và giữ connection theo thread thay bạn.
- **Vì sao kiểm `executeUpdate() != 1`?** Điều kiện `balance >= ?` không khớp thì 0 dòng đổi: hết tiền, phải huỷ.
- **Bẫy:** "Hai câu trong cùng một method Java là một transaction." Không có `setAutoCommit(false)` thì mỗi câu đã commit riêng.
