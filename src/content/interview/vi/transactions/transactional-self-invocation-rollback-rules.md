---
title: "Những cạm bẫy của @Transactional: self-invocation, checked exception, readOnly và timeout?"
level: mid
access: free
order: 410
subtopic: spring-transactional
tags: [spring, transactional, aop]
posts: [orm-va-jpa-phan-2, ioc-va-dependency-injection, spring-aop-proxy-advice-va-bean-post-processor]
related: [transactional-propagation-requires-new-nested, lost-update-write-skew-serializable, long-transaction-harm-idle-in-transaction]
quiz:
  question: "Cấu hình mặc định: method `@Transactional` ghi 2 dòng rồi ném `IOException` (checked exception) ra ngoài. Hai dòng đó thế nào?"
  options:
    - "Bị rollback, vì mọi exception đều làm rollback"
    - "Được commit, vì mặc định chỉ rollback với `RuntimeException` và `Error`"
    - "Bị rollback, nhưng chỉ khi method là `public`"
    - "Treo transaction tới khi hết timeout rồi rollback"
  answer: 1
  why: "Mặc định Spring chỉ rollback với unchecked exception (`RuntimeException`, `Error`); checked exception vẫn commit trừ khi khai báo `rollbackFor = Exception.class`."
  wrong:
    - "Mặc định chỉ `RuntimeException` và `Error` làm rollback. `IOException` không thuộc hai loại đó."
    - "`public` liên quan tới việc proxy có chặn được method hay không, không đổi luật rollback."
    - "Exception ra khỏi method là Spring kết thúc transaction ngay, không đợi timeout."
---

## Trả lời ngắn

`@Transactional` chạy qua proxy (lớp bọc ngoài bean), nên gọi method trong cùng class không mở transaction. Mặc định chỉ `RuntimeException` và `Error` làm rollback.

```mermaid
flowchart TD
  C["Bean khác gọi place"] --> P["Proxy mở transaction"]
  P --> M["Method chạy"]
  M -->|"RuntimeException, Error"| RB["Rollback"]
  M -->|"xong, hoặc checked exception"| CM["Commit"]
  S["this.place trong class"] -->|"bỏ qua proxy"| N["Không có transaction"]
```

**3 ý phải nói:**

1. Gọi `this.method()` thì không có transaction.
2. Checked exception mặc định vẫn commit.
3. `timeout` không ngắt code Java đang chạy.

## 1. `this::place` bỏ qua proxy nên không có transaction

`place` ghi đơn hàng rồi ghi các dòng hàng. Bước thứ hai lỗi, đáng lẽ đơn phải rollback, nhưng nó vẫn nằm trong database:

```java
@Service class OrderService {
    public void placeAll(List<Order> orders) { orders.forEach(this::place); } // không có transaction
    @Transactional public void place(Order o) { ... }
}
```

Transaction do proxy mở, mà `this` là object thật nằm sau proxy. Chuyển `place` sang bean khác, hoặc bọc đoạn code bằng `TransactionTemplate`. Method `private` cũng bị bỏ qua vì proxy không chặn được nó.

## 2. `IOException` vẫn commit nếu không khai `rollbackFor`

Method lưu đơn xong, xuất file hoá đơn thì ném `IOException`. Đây là checked exception nên Spring vẫn commit, người dùng thấy lỗi mà đơn đã lưu. Khai `rollbackFor = Exception.class`, hoặc từ Spring 6.2 đổi cho cả app bằng `@EnableTransactionManagement(rollbackOn = ALL_EXCEPTIONS)`.

Nếu method tự bắt exception rồi chỉ ghi log, proxy không thấy lỗi nào và cũng commit.

## 3. `timeout` và `readOnly` chỉ có tác dụng ở nơi mở transaction

Đặt `timeout = 5` rồi chạy vòng lặp Java 8 giây thì vòng lặp vẫn chạy hết. Giới hạn này áp lên câu SQL, nên câu SQL kế tiếp mới báo lỗi. `readOnly = true` làm Hibernate bỏ kiểm tra thay đổi, nhưng không tự chuyển sang replica. Method tham gia một transaction có sẵn thì hai giá trị này của nó bị bỏ qua.

## Câu hỏi nối tiếp

- **Đặt `@Transactional` ở controller được không?** Được nhưng không nên; transaction sẽ kéo dài hơn phần cần ghi. Đặt ở service.
- **Gọi Kafka/HTTP sau khi lưu?** `@TransactionalEventListener(phase = AFTER_COMMIT)` nếu mất được; không được mất thì outbox.
- **Bẫy:** Thấy exception trong log chưa có nghĩa là đã rollback. Checked exception mặc định vẫn commit, nên retry có thể tạo đơn thứ hai.
