---
title: "Khi nào cần transaction nhiều document trong MongoDB, giá phải trả là gì, retry thế nào?"
level: senior
access: pro
order: 880
subtopic: mongodb
tags: [mongodb, nosql, transactions, spring-data]
posts: [chon-database-sql-nosql-newsql]
related: [mongodb-atomic-update-stock-decrement, mongodb-embed-vs-reference, acid-vs-base-cap-database]
quiz:
  question: "Trong một transaction, lệnh update ví báo lỗi có label `TransientTransactionError` vì write conflict. Làm gì?"
  options:
    - "Chạy lại cả transaction từ đầu"
    - "Chỉ gửi lại lệnh commit"
    - "Chạy lại riêng lệnh update bị lỗi rồi commit"
    - "Tăng `transactionLifetimeLimitSeconds` để transaction chờ lâu hơn"
  answer: 0
  why: "`TransientTransactionError` nghĩa là cả transaction có thể chạy lại. Transaction đã bị huỷ vì write conflict, nên phải bắt đầu lại từ lệnh đầu tiên."
  wrong:
    - "Gửi lại commit là cách xử lý `UnknownTransactionCommitResult`, khi chưa biết commit đã xong chưa."
    - "Transaction đã bị huỷ. Không còn gì để chạy tiếp hay commit."
    - "Transaction bị huỷ vì write conflict, không phải vì hết thời gian."
---

## Trả lời ngắn

Cần khi một thao tác sửa **nhiều document** và phải cùng thành công hoặc cùng thất bại, như chuyển tiền giữa hai ví. Ghi **một document** thì đã atomic sẵn.

| Tình huống | Cần transaction? |
|---|---|
| Sửa đơn và các dòng hàng nhúng trong đơn | Không, một document |
| Trừ tồn kho một sản phẩm | Không, một lệnh update |
| Trừ ví A, cộng ví B | Có |

**3 ý phải nói:**

1. Một document là atomic sẵn.
2. Transaction tốn hơn, sống dưới 60 giây.
3. Lỗi tạm thời thì chạy lại cả transaction.

## 1. Bật thế nào trong Spring?

Transaction cần replica set hoặc sharded cluster. Spring tắt transaction cho đến khi có bean `MongoTransactionManager`. Có rồi thì `@Transactional` chạy được.

```java
@Bean
MongoTransactionManager txManager(MongoDatabaseFactory factory) {
  return new MongoTransactionManager(factory);
}

@Transactional
public void transfer(String from, String to, long amount) {
  wallets.debit(from, amount);
  wallets.credit(to, amount);
}
```

## 2. Giá phải trả là gì?

Tốn hơn lệnh ghi một document. Mặc định một transaction sống dưới 60 giây (`transactionLifetimeLimitSeconds`), nên giữ ngắn và không gọi API ngoài bên trong.

Lệnh ghi bên ngoài đụng vào document mà transaction đã sửa thì phải chờ. Ngược lại, document bị sửa bên ngoài trước, transaction sửa sau thì transaction bị huỷ vì write conflict.

## 3. Retry thế nào?

Nhìn error label. `TransientTransactionError`: chạy lại cả transaction. `UnknownTransactionCommitResult`: gửi lại lệnh commit. Callback API `withTransaction` của driver đã retry sẵn cả hai.

## Câu hỏi nối tiếp

- **Tránh transaction bằng cách nào?** Nhúng những dữ liệu hay đổi cùng nhau vào một document.
- **Chạy lại có ghi hai lần không?** Transaction bị huỷ thì không ghi gì. Việc bên ngoài như gửi mail thì làm sau khi commit.
- **Bẫy:** "MongoDB có transaction rồi, cứ thiết kế như SQL." Chia nhiều collection nhỏ rồi nối bằng transaction thì tốn. Transaction không thay cho thiết kế schema.
