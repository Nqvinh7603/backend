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

Spring giữ transaction trong **ThreadLocal** của thread đang gọi. `parallelStream()` chạy trên thread của **common pool**, nên các thread đó **nằm ngoài transaction**.

| Thứ cần có | Thread gọi | Thread của `parallelStream` |
| --- | --- | --- |
| Transaction | có | không |
| Persistence context, lazy load | có | không an toàn: `Session` không thread-safe |
| `SecurityContext`, MDC | có | không |

**3 ý phải nói:**

1. Transaction gắn với một thread.
2. Thread khác ghi riêng, không rollback chung.
3. Muốn nhanh: query gộp, batch, hoặc lô nhỏ có chủ đích.

## 1. Sai thế nào khi chạy thật?

Giống chia việc cho người ngoài công ty: họ làm được, nhưng không ký vào hợp đồng của bạn, huỷ hợp đồng không huỷ được phần họ đã làm.

- Phần tử lỗi giữa chừng: phần đã ghi ở thread khác **không rollback**.
- Đọc quan hệ lazy trong lambda: nhiều thread dùng chung một `Session`, lỗi thất thường; entity nạp ngay trong thread đó thì `LazyInitializationException`.
- Common pool dùng chung cả JVM: một job nặng làm chậm mọi `parallelStream` khác.

## 2. Viết lại thế nào?

Việc chậm thường do **N+1** hoặc ghi từng dòng, không phải do thiếu thread:

```java
@Transactional
public void reprice(List<Long> ids) {
    List<Order> orders = repo.findAllById(ids);   // 1 query thay vì N
    orders.forEach(Order::reprice);               // dirty checking, flush theo batch
}
// spring.jpa.properties.hibernate.jdbc.batch_size=50
```

Thật sự cần song song: chia danh sách thành lô, mỗi lô một transaction riêng trên executor có giới hạn, và chấp nhận lô nào lỗi thì chạy lại lô đó.

## Câu hỏi nối tiếp

- **`@Async` có cùng vấn đề?** Có, xem [Bẫy của @Async](https://steelreed.com/interview/concurrency/spring-async-pitfalls/).
- **Virtual thread thì sao?** Vẫn là thread khác, transaction không đi theo.
- **Bẫy:** "Nhiều thread hơn thì nhanh hơn." Thêm thread vẫn bị giới hạn bởi pool connection database, thường chỉ 10.
