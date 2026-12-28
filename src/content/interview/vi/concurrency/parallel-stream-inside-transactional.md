---
title: "AI “tăng tốc” job bằng `parallelStream()` trong method `@Transactional`. Code đó sai ở đâu?"
level: mid
access: pro
order: 440
subtopic: async-virtual-threads
tier: extended
tags: [parallel-stream, transactional, threadlocal, spring, ai-generated-code]
posts: [ba-cau-tu-hoi-khi-review-code-ai, completablefuture-va-lap-trinh-bat-dong-bo]
related: [spring-async-pitfalls, threadlocal-leak-context-propagation, parallel-stream-and-stream-performance]
quiz:
  question: "Trong method `@Transactional`, `orders.parallelStream().forEach(o -> repo.save(update(o)))`. Giữa chừng một phần tử ném exception. Kết quả?"
  options:
    - "Mọi thay đổi rollback, vì cả stream nằm trong một transaction"
    - "Phần chạy trên thread của common pool không thuộc transaction đó, có thể đã ghi và không rollback theo"
    - "Spring tự chia transaction cho từng thread và rollback tất cả"
    - "`parallelStream` tự chạy tuần tự khi có `@Transactional`"
  answer: 1
  why: "Spring gắn transaction vào thread hiện tại qua ThreadLocal. Thread của ForkJoinPool.commonPool không thấy transaction đó, nên mỗi save tự chạy riêng (hoặc ném lỗi), không rollback cùng nhau; lazy loading cũng hỏng."
  wrong:
    - "Transaction chỉ gắn với thread gọi method. Phần chạy trên thread đó rollback, còn save ở thread khác đã commit riêng."
    - "Spring không mở hay nối transaction cho thread khác. Mỗi `save` ở đó tự commit riêng, không ai rollback hộ."
    - "Stream API không biết gì về annotation của Spring, nên vẫn chia việc cho common pool như thường."
---

## Trả lời ngắn

Spring giữ transaction trong `ThreadLocal` của thread đang gọi. `parallelStream()` chia việc sang thread của common pool, và các thread đó nằm ngoài transaction.

| Thứ cần có | Thread gọi | Thread của `parallelStream` |
| --- | --- | --- |
| Transaction | có | không |
| Persistence context, lazy load | có | không an toàn: `Session` không thread-safe |
| `SecurityContext`, MDC | có | không |

**3 ý phải nói:**

1. Transaction gắn với một thread.
2. Thread khác ghi riêng, không rollback chung.
3. Muốn nhanh thì gộp query, ghi theo batch.

## 1. Một đơn lỗi, các `save` ở thread khác không rollback

Job đổi giá 1.000 đơn hàng, `parallelStream()` chia cho thread gọi và các thread của common pool. Giữa chừng một đơn ném exception. Phần chạy trên thread gọi được rollback, còn mỗi `save` ở thread khác đã commit trong transaction riêng của nó. Trong bảng giờ lẫn cả giá cũ và giá mới.

Lambda đọc quan hệ lazy cũng hỏng. Nhiều thread dùng chung một `Session` thì lỗi lúc có lúc không; entity nạp ngay trong thread phụ thì ném `LazyInitializationException`. Common pool lại dùng chung cả JVM, nên job này còn làm chậm mọi `parallelStream` khác.

## 2. Gộp query và ghi theo batch trên một thread

Job kiểu này thường chậm vì N+1 hoặc ghi từng dòng. Sửa đúng chỗ đó thì một thread là đủ:

```java
@Transactional
public void reprice(List<Long> ids) {
    List<Order> orders = repo.findAllById(ids);   // 1 query thay vì N
    orders.forEach(Order::reprice);               // dirty checking, flush theo batch
}
// spring.jpa.properties.hibernate.jdbc.batch_size=50
```

Với batch 50, 1.000 lệnh `UPDATE` được gửi trong 20 lượt.

Dữ liệu lớn tới mức vẫn cần song song thì chia danh sách thành lô. Mỗi lô chạy một transaction riêng trên executor có giới hạn, lô nào lỗi thì chạy lại lô đó.

## Câu hỏi nối tiếp

- **`@Async` có cùng vấn đề?** Có, xem [Bẫy của @Async](https://steelreed.com/interview/concurrency/spring-async-pitfalls/).
- **Virtual thread thì sao?** Vẫn là thread khác, transaction không đi theo.
- **Bẫy:** Tăng số thread để job nhanh hơn mà quên connection pool, thường chỉ có 10 kết nối. Các thread thừa chỉ đứng chờ, và request khác cũng hết kết nối theo.
