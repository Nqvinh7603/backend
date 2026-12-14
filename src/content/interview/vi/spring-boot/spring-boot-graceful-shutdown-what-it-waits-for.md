---
title: "Bật `server.shutdown=graceful` rồi, khi nhận SIGTERM Spring Boot chờ những gì, và việc nào vẫn bị cắt ngang?"
level: mid
access: pro
order: 550
subtopic: jobs-ops
tags: [graceful-shutdown, lifecycle, async, deploy]
posts: [graceful-shutdown-spring-boot-khong-rot-request, spring-boot-auto-configuration-va-vong-doi]
related: [zero-downtime-rolling-update-graceful-shutdown, kubernetes-readiness-liveness-probes, spring-scheduled-pitfalls-thread-pool, executorservice-thread-pool-basics]
quiz:
  question: "App bật graceful shutdown. Lúc nhận SIGTERM, một task `@Async` gửi email đang chạy dở. Mặc định chuyện gì xảy ra?"
  options:
    - "Spring chờ task xong rồi mới tắt, vì graceful áp dụng cho mọi thread"
    - "Task bị cắt ngang: graceful chỉ chờ HTTP request, executor phải bật await-termination riêng"
    - "Task được đẩy sang pod khác chạy tiếp"
    - "Spring từ chối tắt cho tới khi hàng đợi `@Async` rỗng"
  answer: 1
  why: "`server.shutdown=graceful` chỉ áp dụng cho web server. Executor của `@Async` mặc định không chờ; cần `spring.task.execution.shutdown.await-termination=true` và một khoảng chờ."
---

## Trả lời ngắn

Graceful shutdown chỉ lo **HTTP request đang chạy**: web server **ngừng nhận request mới**, chờ request cũ tối đa **`timeout-per-shutdown-phase`** (mặc định 30 giây). `@Async`, `@Scheduled` **không được chờ** nếu không cấu hình.

```mermaid
flowchart TD
  S["SIGTERM"] --> R["Readiness: REFUSING_TRAFFIC"]
  R --> W["Web server ngừng nhận,<br/>chờ request cũ ≤ 30 s"]
  W --> L["Dừng listener Kafka,<br/>scheduler"]
  L --> B["Huỷ bean: executor,<br/>pool DB"]
  B --> E["JVM thoát"]
```

**3 ý phải nói:**

1. Graceful chỉ áp dụng cho web server.
2. Quá timeout thì request vẫn bị cắt.
3. Executor phải bật chờ riêng.

## 1. Thứ tự tắt thế nào?

Giống quán ăn đóng cửa: khoá cửa trước, phục vụ nốt khách đang ngồi, rồi mới tắt bếp và cho nhân viên về.

- Spring đóng context: các bean `SmartLifecycle` dừng theo phase, web server dừng **đầu tiên**.
- Request quá `spring.lifecycle.timeout-per-shutdown-phase` bị **cắt**, context tắt tiếp.
- Sau đó mới huỷ bean: lúc này pool DB đóng, task nền còn chạy sẽ lỗi.

Từ Spring Boot 3.4 graceful là **mặc định**; bản cũ hơn phải tự bật `server.shutdown=graceful`.

## 2. Cái gì không được chờ?

| Việc đang chạy | Mặc định | Cấu hình |
|---|---|---|
| HTTP request | chờ tới timeout | `server.shutdown=graceful` |
| `@Async` | cắt ngang | `spring.task.execution.shutdown.await-termination=true` + `await-termination-period` |
| `@Scheduled` | cắt ngang | `spring.task.scheduling.shutdown.await-termination=true` |
| Thread tự `new Thread()` | bị giết khi JVM thoát | dùng executor do Spring quản lý |

## 3. Tổng thời gian phải vừa với nền tảng

Kubernetes chờ `terminationGracePeriodSeconds` (mặc định 30 giây) rồi **SIGKILL**. Graceful 30 giây cộng `preStop` 10 giây là vượt: pod bị giết giữa chừng (exit 137). Đặt grace period lớn hơn tổng các bước.

## Câu hỏi nối tiếp

- **Request dài hơn timeout, như export 2 phút?** Đưa sang job nền có trạng thái, client hỏi kết quả sau; đừng tăng timeout lên vài phút.
- **Kiểm chứng thế nào?** Bắn tải liên tục, gửi `kill -TERM`, số request lỗi phải bằng 0.
- **Bẫy:** "Bật graceful là mọi việc đang chạy được làm xong." Nó chỉ chờ HTTP, và chỉ chờ tới timeout.
