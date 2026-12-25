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

Tomcat dùng mô hình **một thread cho một request**: thread giữ request tới khi trả response. Pool mặc định tối đa **200 thread**. Hết thread thì request mới xếp hàng.

| Property | Mặc định | Ý nghĩa |
|---|---|---|
| `server.tomcat.threads.max` | 200 | Số request xử lý cùng lúc |
| `server.tomcat.max-connections` | 8192 | Số kết nối giữ mở |
| `server.tomcat.accept-count` | 100 | Hàng đợi khi đã đầy kết nối |

**3 ý phải nói:**

1. Một request chiếm một thread tới khi xong.
2. Mặc định tối đa 200 worker thread.
3. Lời gọi chậm làm cạn pool.

## 1. Vì sao app treo dù CPU thấp?

Giống quầy có 200 nhân viên: ai cũng đứng chờ kho trả lời thì khách sau phải xếp hàng. Thread đang **chờ I/O** (database, API khác) vẫn bị chiếm.

## 2. Xử lý thế nào?

- Đặt **timeout** cho mọi lời gọi ra ngoài.
- Đo trước khi tăng `threads.max`: thêm thread thì connection pool của database thành điểm nghẽn.
- Việc chạy lâu: đẩy sang queue hoặc `@Async`.

## 3. Virtual thread giúp gì?

```yaml
spring:
  threads:
    virtual:
      enabled: true   # Boot 3.2+, Java 21+
```

Mỗi request chạy trên một virtual thread; chờ I/O không còn giữ thread của hệ điều hành. Connection pool vẫn là giới hạn.

## Câu hỏi nối tiếp

- **Đổi Tomcat sang Jetty được không?** Được: loại `spring-boot-starter-tomcat`, thêm `spring-boot-starter-jetty`.
- **Controller có thread-safe không?** Controller là singleton dùng chung cho mọi thread; đừng giữ state của request trong field.
- **Bẫy:** "200 thread là 200 user." Đó là 200 request đang xử lý cùng lúc; request nhanh thì phục vụ được nhiều user hơn hẳn.
