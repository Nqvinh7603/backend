---
title: "Virtual thread ở Java 21 giúp gì, không giúp gì, và có còn cần CompletableFuture không?"
level: senior
access: pro_only
order: 460
subtopic: async-virtual-threads
tags: [virtual-thread, java-21, loom]
posts: [executorservice-va-virtual-thread, he-dieu-hanh-kernel-process-thread, completablefuture-va-lap-trinh-bat-dong-bo]
related: [thread-pool-sizing, completablefuture-vs-future, threadlocal-leak-context-propagation, process-vs-thread-java]
quiz:
  question: "Chuyển service sang virtual thread. Request chủ yếu chờ DB, pool Hikari có 10 connection. Điều gì đúng?"
  options:
    - "Mỗi request có latency thấp hơn vì virtual thread chạy code nhanh hơn"
    - "Nhiều request chờ được cùng lúc hơn, nhưng DB vẫn chỉ chạy 10 query song song"
    - "Nên gom virtual thread vào một pool cố định để tái sử dụng chúng"
    - "Hikari tự nới số connection theo số virtual thread đang chạy"
  answer: 1
  why: "Virtual thread tăng số việc chờ I/O chạy cùng lúc chứ không làm từng request nhanh hơn, và không đổi kích thước pool DB. Virtual thread rẻ nên tạo mới cho mỗi task, không pool."
  wrong:
    - "Virtual thread chạy cùng code trên cùng CPU với tốc độ như cũ. Nó chỉ rẻ hơn lúc đứng chờ."
    - "Pool là để dùng lại thứ đắt, còn virtual thread thì rẻ: mỗi task tạo một cái. Cần giới hạn thì dùng `Semaphore`."
    - "Hikari dừng ở `maximumPoolSize`. Thread dư phải chờ connection, chờ quá lâu thì bị timeout."
---

## Trả lời ngắn

Virtual thread là **thread rẻ do JVM quản lý**: gặp I/O chặn thì **tự nhường thread thật** cho việc khác. Nó tăng **số request chờ I/O chạy cùng lúc**, **không** làm từng request nhanh hơn.

```mermaid
flowchart TD
  V["Hàng nghìn virtual thread"] -->|"mount"| C["Vài carrier thread<br/>cỡ số core"]
  C -->|"gặp I/O blocking"| U["Unmount, nhả carrier"]
  U -->|"I/O xong"| C
  C --> D["Vẫn tranh DB pool<br/>giới hạn bằng Semaphore"]
```

**3 ý phải nói:**

1. Không pool virtual thread.
2. Giới hạn tài nguyên bằng `Semaphore`.
3. Việc nặng CPU không nhanh hơn.

## 1. Virtual thread là gì?

Giống nhà hàng: thread thường là mỗi khách một bồi bàn đứng chờ khách gọi món; virtual thread là bồi bàn đi phục vụ bàn khác trong lúc khách còn đọc menu.

```java
try (var exec = Executors.newVirtualThreadPerTaskExecutor()) {
    exec.submit(() -> callDatabase());   // mỗi task một virtual thread mới
}
```

## 2. Giúp gì, không giúp gì?

| Việc | Có lợi? |
|---|---|
| Nhiều request chờ DB, API | có, phục vụ nhiều hơn cùng lúc |
| Một request đơn lẻ | không nhanh hơn |
| Tính toán nặng CPU | không |
| Pool kết nối DB | không đổi kích thước |

## 3. Bẫy khi chuyển sang?

- Pool DB 10 kết nối thì vẫn chỉ 10 truy vấn cùng lúc; phần còn lại chờ.
- `ThreadLocal` lớn nhân theo hàng nghìn thread.
- `synchronized` bám carrier thread đã được sửa từ JDK 24; dùng Java 25 LTS.

## Câu hỏi nối tiếp

- **Bật trong Spring Boot thế nào?** `spring.threads.virtual.enabled=true`.
- **Còn cần `CompletableFuture` không?** Ít hơn; chủ yếu cho pipeline không chặn hoặc API sẵn trả CF.
- **Bẫy:** "Virtual thread làm request nhanh hơn." Nó tăng số request phục vụ cùng lúc, không giảm thời gian chờ DB.
