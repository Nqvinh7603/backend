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

Virtual thread là thread rẻ do JVM quản lý. Gặp I/O chặn, nó nhường thread thật cho việc khác. Nhờ vậy nhiều request chờ được cùng lúc hơn, còn từng request không nhanh lên.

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

## 1. Virtual thread giúp gì khi chờ I/O

Tomcat mặc định tối đa 200 thread. Nếu mỗi request chờ API đối tác một giây thì server chỉ phục vụ được 200 request mỗi giây, trong khi CPU gần như rảnh. Với virtual thread, lúc chờ thì thread thật (carrier) được trả lại, nên vài carrier gánh được hàng nghìn request đang chờ.

```java
try (var exec = Executors.newVirtualThreadPerTaskExecutor()) {
    exec.submit(() -> callDatabase());   // mỗi task một virtual thread mới
}
```

Tạo nó rất rẻ nên mỗi task một cái, xong thì bỏ.

## 2. DB pool và CPU vẫn là giới hạn

Đổi sang virtual thread xong, chỗ nghẽn dời xuống DB. Hikari có 10 connection thì chỉ 10 query chạy cùng lúc, request thứ 11 phải chờ và chờ lâu quá thì timeout. Trước đây 200 thread vô tình chặn bớt tải cho bạn, giờ phải tự đặt `Semaphore` trước API hay tài nguyên có hạn.

Việc nặng CPU như resize ảnh thì không được lợi gì, vì số core vẫn thế.

## 3. Kiểm tra `ThreadLocal` và `synchronized` trước khi bật

`ThreadLocal` giữ object lớn sẽ nhân lên theo hàng nghìn thread. Trên Java 21, chờ I/O trong khối `synchronized` còn ghim luôn carrier; JDK 24 đã sửa, nên hãy chạy trên Java 25 LTS.

## Câu hỏi nối tiếp

- **Bật trong Spring Boot thế nào?** `spring.threads.virtual.enabled=true`.
- **Còn cần `CompletableFuture` không?** Ít hơn. Gọi tuần tự kiểu chặn dễ đọc hơn; giữ nó khi cần ghép nhiều kết quả hoặc thư viện đã trả về nó.
- **Bẫy:** Hứa là latency sẽ giảm. Query 50 ms vẫn mất 50 ms, chỉ có số request chờ cùng lúc tăng lên.
