---
title: "Tomcat nhúng trong Spring Boot xử lý request thế nào? Mặc định có bao nhiêu thread?"
level: mid
access: pro
order: 390
subtopic: web-mvc
tags: [tomcat, thread-pool, virtual-threads]
posts: [spring-mvc-dispatcherservlet-va-view]
related: [spring-mvc-dispatcherservlet-request-flow, spring-mvc-vs-webflux-when-to-use]
quiz:
  question: "Tomcat để mặc định 200 thread. Cả 200 đang chờ một API bên ngoài trả lời chậm 30 giây. Một request `/health` mới tới thì sao?"
  options:
    - "Phải xếp hàng chờ thread rảnh, có thể timeout"
    - "Được phục vụ ngay vì `/health` không gọi API chậm"
    - "Tomcat tự tạo thêm thread thứ 201 để xử lý"
    - "CPU lên 100% nên request bị từ chối"
  answer: 0
  why: "Mỗi request cần một worker thread từ đầu tới cuối. Cả pool đang bị giữ vì chờ I/O, nên request mới phải xếp hàng, kể cả endpoint rất nhẹ."
  wrong:
    - "Endpoint nhẹ vẫn cần một worker thread để chạy, mà pool đã hết thread rảnh."
    - "Pool dừng ở `server.tomcat.threads.max`; Tomcat không tạo thêm thread vượt giới hạn."
    - "Thread đang chờ I/O gần như không dùng CPU. App treo trong khi CPU vẫn thấp."
---

## Trả lời ngắn

Tomcat giao mỗi request cho một worker thread, thread đó bận tới khi trả xong response. Mặc định tối đa 200 thread, hết thì request mới xếp hàng.

| Property | Mặc định | Ý nghĩa |
|---|---|---|
| `server.tomcat.threads.max` | 200 | Số request xử lý cùng lúc |
| `server.tomcat.max-connections` | 8192 | Số kết nối giữ mở |
| `server.tomcat.accept-count` | 100 | Hàng đợi khi đã đầy kết nối |

**3 ý phải nói:**

1. Một request chiếm một thread tới khi xong.
2. Mặc định tối đa 200 worker thread.
3. Lời gọi ra ngoài bị chậm làm cạn pool.

## 1. Thread chờ I/O làm cạn pool dù CPU thấp

Cổng thanh toán bình thường trả lời trong 50 ms, hôm nay mất 30 giây. Thread nào gọi sang đó cũng chờ đủ 30 giây, gần như không dùng CPU nhưng vẫn bị tính là bận.

Với 200 thread, app chỉ còn xử lý được khoảng 200 / 30 ≈ 7 request mỗi giây. Cả 200 thread cùng chờ thì `/health` cũng xếp hàng, dù nó không gọi cổng thanh toán.

## 2. Đặt timeout trước khi tăng `threads.max`

Mọi lời gọi ra ngoài cần có timeout, để thread được trả về pool sau vài giây. Việc chạy lâu thì đẩy sang queue hoặc `@Async` rồi trả response ngay.

Tăng `threads.max` thì phải đo trước. HikariCP mặc định chỉ có 10 connection, nên thêm thread thường chỉ thêm người chờ connection.

## 3. Virtual thread bỏ giới hạn 200 worker thread

```yaml
spring:
  threads:
    virtual:
      enabled: true   # Boot 3.2+, Java 21+
```

Bật lên thì mỗi request chạy trên một virtual thread và `threads.max` hết tác dụng. Lúc chờ I/O, virtual thread nhả thread của hệ điều hành. Connection pool của database vẫn giới hạn như cũ.

## Câu hỏi nối tiếp

- **Đổi Tomcat sang Jetty được không?** Được: loại `spring-boot-starter-tomcat`, thêm `spring-boot-starter-jetty`.
- **Controller có thread-safe không?** Controller là singleton, mọi thread dùng chung. Đừng giữ dữ liệu của request trong field.
- **Bẫy:** Đừng quy 200 thread thành 200 user. Request xong trong 50 ms thì một thread phục vụ được 20 request mỗi giây, nên cùng pool đó gánh được nhiều user hơn hẳn.
