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

Cần khi một thao tác sửa nhiều document và phải cùng thành công hoặc cùng thất bại, như chuyển tiền giữa hai ví. Ghi một document thì không cần.

| Tình huống | Cần transaction? |
|---|---|
| Sửa đơn và các dòng hàng nhúng trong đơn | Không, một document |
| Trừ tồn kho một sản phẩm | Không, một lệnh update |
| Trừ ví A, cộng ví B | Có |

**3 ý phải nói:**

1. Một document là atomic sẵn.
2. Transaction tốn hơn, sống dưới 60 giây.
3. Lỗi tạm thời thì chạy lại cả transaction.

## 1. Chuyển tiền giữa hai ví trong transaction

App sập giữa chừng thì ví A mất tiền mà ví B chưa nhận. Hai ví là hai document nên phải bọc vào transaction:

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

Thiếu bean ở trên thì Spring không mở transaction MongoDB nào. MongoDB cũng phải chạy replica set hoặc sharded cluster.

## 2. Write conflict và thời gian sống của transaction

Transaction đã sửa ví A thì lệnh ghi bên ngoài vào ví A phải chờ. Nếu bên ngoài sửa trước, rồi transaction mới đụng tới, transaction bị huỷ vì write conflict.

Transaction càng lâu càng dễ bị vậy, nên giữ ngắn, đừng gọi API ngoài bên trong. Mặc định nó chỉ được sống dưới 60 giây (`transactionLifetimeLimitSeconds`). Suôn sẻ thì vẫn tốn hơn ghi một document.

## 3. Retry transaction theo label lỗi

Gặp `TransientTransactionError` thì chạy lại cả transaction từ lệnh đầu, vì lần trước đã bị huỷ. Gặp `UnknownTransactionCommitResult` thì chỉ gửi lại commit, do chưa rõ nó đã xong chưa.

`withTransaction` của driver retry sẵn cả hai. `@Transactional` thì không, bạn phải tự gọi lại method từ bên ngoài.

## Câu hỏi nối tiếp

- **Tránh transaction bằng cách nào?** Nhúng những dữ liệu hay đổi cùng nhau vào một document.
- **Chạy lại có ghi hai lần không?** Transaction bị huỷ thì không ghi gì. Việc bên ngoài như gửi mail thì làm sau khi commit.
- **Bẫy:** Chia bảng như SQL rồi nối lại bằng transaction. Thao tác nào cũng đụng nhiều document, dễ write conflict.
